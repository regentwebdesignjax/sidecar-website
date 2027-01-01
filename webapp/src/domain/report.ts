import type { Cycle } from "./cycle";
import { type Day, addDays, dayOf, instantOn, shortDay } from "./dates";
import { type Cents, type Envelope, type Transaction, remaining } from "./types";

/**
 * Spending over a stretch of the calendar or a pay period. Ported from
 * Reporting in the iPhone app; the two must agree. The headline, the bars,
 * money in and the envelope list all cover one window. They add up, except
 * that a bar with more refunded than spent shows zero, not less.
 */
export type CurrentRange = "period" | "today" | "week" | "month" | "3m" | "year";
/** Reaching further back. Web only for now: the iPhone app has just the ranges above. */
export type LookBack = "12m" | "24m" | `month:${string}` | `year:${string}`;
export type RangeId = CurrentRange | LookBack;

export const RANGES: { id: CurrentRange; label: string }[] = [
  { id: "period", label: "Pay period" },
  { id: "today", label: "Today" },
  { id: "week", label: "Week" },
  { id: "month", label: "Month" },
  { id: "3m", label: "3 months" },
  { id: "year", label: "Year" },
];

export const isLookBack = (range: RangeId): range is LookBack =>
  !RANGES.some(({ id }) => id === range);

/** How far back reports go, in months before this one. */
const REACH = 24;

/** The past months and years with anything in them to report on, newest first. */
export function lookBacks(transactions: Transaction[], zone: string, now: number) {
  const today = dayOf(now, zone);
  const first = firstDay(transactions, zone) ?? today;
  const months: { id: LookBack; label: string }[] = [];
  for (let back = 1; back <= REACH; back++) {
    const month = monthStart(today, -back);
    if (monthStart(month, 1) <= first) break;
    months.push({ id: `month:${month.slice(0, 7)}`, label: monthYear(month) });
  }
  const thisYear = Number(today.slice(0, 4));
  const years: { id: LookBack; label: string }[] = [thisYear - 1, thisYear - 2]
    .filter((year) => `${year}-12-31` >= first)
    .map((year) => ({ id: `year:${year}`, label: String(year) }));
  return { months, years };
}

export interface Bucket {
  /** Under the bar. */
  label: string;
  /** In full, for the tooltip and the table: `Dec 1 to Dec 7`. */
  title: string;
  amount: Cents;
  /** Holds right now. Not always the last: Today lays out the evening too. */
  current: boolean;
}

export interface Report {
  /** What is really shown: Pay period is the month until a paycheck has funded an envelope. */
  range: RangeId;
  title: string;
  comparison: string;
  buckets: Bucket[];
  spent: Cents;
  income: Cents;
  net: Cents;
  /** Percent against the same stretch of the window before, or null with nothing to compare. */
  delta: number | null;
  /** Spending by envelope, largest first. */
  breakdown: { envelopeId: string | null; spent: Cents }[];
  /** The window itself, in milliseconds: from `start` up to but not including `end`. */
  start: number;
  end: number;
  /** The budget's first day, when a look back starts before it. */
  recordsStart: Day | null;
}

const isIncome = (t: Transaction) => t.amount > 0 && t.envelopeId === null;

/** Net of refunds and never below zero: a refund can land after the window its purchase was in. */
const netSpending = (transactions: Transaction[]): Cents =>
  Math.max(
    0,
    transactions.reduce((sum, t) => (isIncome(t) ? sum : sum - t.amount), 0),
  );

const format = (day: Day, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-US", { timeZone: "UTC", ...options }).format(
    Date.parse(`${day}T00:00:00Z`),
  );

/** The first of the month, so many months away. */
function monthStart(day: Day, months: number): Day {
  return new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1 + months, 1))
    .toISOString()
    .slice(0, 10);
}

const monthYear = (day: Day) => format(day, { month: "long", year: "numeric" });

/** The day of the earliest entry. */
function firstDay(transactions: Transaction[], zone: string): Day | null {
  if (transactions.length === 0) return null;
  return dayOf(transactions.reduce((least, t) => Math.min(least, t.at), Infinity), zone);
}

const hourLabel = (hour: number) => `${hour % 12 || 12}${hour < 12 ? "a" : "p"}`;
const hourTitle = (hour: number) => `${hour % 12 || 12} ${hour % 24 < 12 ? "AM" : "PM"}`;

/** `counted` narrows what is added up, for a search. Pay periods still come from every transaction. */
export function report(
  requested: RangeId,
  transactions: Transaction[],
  zone: string,
  now: number,
  counted: Transaction[] = transactions,
): Report {
  const today = dayOf(now, zone);
  const tomorrow = addDays(today, 1);
  const midnight = (day: Day) => instantOn(day, 0, zone);
  // Through the end of today, so an entry dated later today still counts.
  const tonight = midnight(tomorrow);
  /** The day after the window's last. A past month or year has an earlier one. */
  let stop = tomorrow;

  // By day: two paychecks on one day are one payday, and it starts at midnight.
  const paydays = [
    ...new Set(
      transactions
        .filter((t) => t.allocations.length > 0 && t.at < tonight)
        .map((t) => dayOf(t.at, zone)),
    ),
  ].sort((a, b) => b.localeCompare(a));
  const range = requested === "period" && paydays.length === 0 ? "month" : requested;

  let from: Day;
  let previous: Day | null;
  let title: string;
  let comparison: string;
  let starts: { at: number; label: string; title: string }[];

  const days = (step: number, label: (day: Day) => string) => {
    const list: typeof starts = [];
    for (let day = from; day < stop; day = addDays(day, step)) {
      const last = addDays(day, step - 1);
      list.push({
        at: midnight(day),
        label: label(day),
        title:
          step === 1
            ? format(day, { weekday: "short", month: "short", day: "numeric" })
            : through(day, last),
      });
    }
    return list;
  };
  const through = (first: Day, last: Day) => {
    const until = last < stop ? last : addDays(stop, -1);
    return until === first
      ? shortDay(first, today)
      : `${shortDay(first, today)} to ${shortDay(until, today)}`;
  };
  /** One bar a month from the start of the window. */
  const monthly = (label: (day: Day, index: number) => string, name: (day: Day) => string) => {
    const list: typeof starts = [];
    for (let day = from; day < stop; day = monthStart(day, 1)) {
      list.push({ at: midnight(day), label: label(day, list.length), title: name(day) });
    }
    return list;
  };
  const monthName = (day: Day) => format(day, { month: "short" });
  const monthDay = (day: Day) => format(day, { month: "short", day: "numeric" });

  switch (range) {
    case "period": {
      from = paydays[0]!;
      previous = paydays[1] ?? null;
      title = `Since ${shortDay(from, today)}`;
      comparison = "vs last pay period";
      // Daily bars for a short period, weekly for a monthly paycheck.
      const length = (Date.parse(tomorrow) - Date.parse(from)) / 86_400_000;
      starts = length <= 16 ? days(1, (day) => String(Number(day.slice(8)))) : days(7, monthDay);
      break;
    }
    case "today":
      from = today;
      previous = addDays(today, -1);
      title = "Today";
      comparison = "vs yesterday";
      starts = [0, 4, 8, 12, 16, 20].map((hour) => ({
        at: instantOn(today, hour, zone),
        label: hourLabel(hour),
        title: `${hourTitle(hour)} to ${hourTitle(hour + 4)}`,
      }));
      break;
    case "week":
      from = addDays(today, -6);
      previous = addDays(from, -7);
      title = "Last 7 days";
      comparison = "vs the 7 days before";
      starts = days(1, (day) => format(day, { weekday: "short" }));
      break;
    case "month":
      from = monthStart(today, 0);
      previous = monthStart(today, -1);
      title = "This month";
      comparison = "vs last month";
      starts = days(7, monthDay);
      break;
    case "3m":
      from = monthStart(today, -2);
      previous = monthStart(today, -5);
      title = "Last 3 months";
      comparison = "vs the 3 before";
      // Half-months: the 1st and the 16th.
      starts = [-2, -1, 0]
        .flatMap((month) => {
          const first = monthStart(today, month);
          const middle = addDays(first, 15);
          return [
            { day: first, last: addDays(middle, -1) },
            { day: middle, last: addDays(monthStart(today, month + 1), -1) },
          ];
        })
        .filter(({ day }) => day < tomorrow)
        .map(({ day, last }) => ({
          at: midnight(day),
          label: monthDay(day),
          title: through(day, last),
        }));
      break;
    case "year":
      from = `${today.slice(0, 4)}-01-01`;
      previous = monthStart(from, -12);
      title = "This year";
      comparison = "vs last year";
      starts = monthly(monthName, (day) => format(day, { month: "long" }));
      break;
    case "12m":
      from = monthStart(today, -11);
      previous = monthStart(today, -23);
      title = "Last 12 months";
      comparison = "vs the 12 before";
      starts = monthly(monthName, monthYear);
      break;
    case "24m":
      from = monthStart(today, -REACH);
      // Nothing to compare with: this is as far back as reports go.
      previous = null;
      title = "Last 2 years";
      comparison = "";
      // Too many bars to name each one.
      starts = monthly((day, index) => (index % 4 === 0 ? monthName(day) : ""), monthYear);
      break;
    default: {
      const [kind, value] = range.split(":") as ["month" | "year", string];
      if (kind === "month") {
        from = `${value}-01`;
        stop = monthStart(from, 1);
        previous = monthStart(from, -1);
        title = monthYear(from);
        comparison = `vs ${monthYear(previous)}`;
        starts = days(7, monthDay);
      } else {
        from = `${value}-01-01`;
        stop = monthStart(from, 12);
        previous = monthStart(from, -12);
        title = value;
        comparison = `vs ${Number(value) - 1}`;
        starts = monthly(monthName, monthYear);
      }
    }
  }

  const start = midnight(from);
  const end = midnight(stop);
  const first = firstDay(transactions, zone);
  const between = (lower: number, upper: number) =>
    counted.filter((t) => t.at >= lower && t.at < upper);
  const window = between(start, end);

  const buckets = starts.map(({ at, label, title }, index) => {
    const upper = starts[index + 1]?.at ?? end;
    return {
      label,
      title,
      amount: netSpending(window.filter((t) => t.at >= at && t.at < upper)),
      current: now >= at && now < upper,
    };
  });

  const spent = netSpending(window);
  const income = window.reduce((sum, t) => (isIncome(t) ? sum + t.amount : sum), 0);

  // Like for like: the first nine days of October against the first nine of
  // September, not against all of September.
  let delta: number | null = null;
  // A look back only compares when the budget was there for the whole window
  // before, or a budget's first months would read as a jump in spending.
  const comparable = !isLookBack(range) || (first !== null && previous !== null && first <= previous);
  if (previous !== null && comparable) {
    const lower = midnight(previous);
    const before = netSpending(between(lower, Math.min(lower + (now - start), start)));
    if (before > 0) delta = Math.round(((spent - before) / before) * 100);
  }

  const byEnvelope = new Map<string | null, Cents>();
  for (const t of window) {
    if (!isIncome(t)) {
      byEnvelope.set(t.envelopeId, (byEnvelope.get(t.envelopeId) ?? 0) - t.amount);
    }
  }

  return {
    range,
    title,
    comparison,
    buckets,
    spent,
    income,
    net: income - spent,
    delta,
    start,
    end,
    recordsStart: isLookBack(range) && first !== null && first > from ? first : null,
    breakdown: [...byEnvelope]
      .map(([envelopeId, amount]) => ({ envelopeId, spent: amount }))
      .filter((e) => e.spent > 0)
      .sort((a, b) => b.spent - a.spent),
  };
}

const usedShare = (cycle: Cycle) =>
  cycle.startedWith > 0 ? cycle.spent / cycle.startedWith : 1;

/**
 * Every envelope that started the pay period with money or has been spent
 * from: overspent first, then by how much of its money is gone.
 */
export function checkIn(envelopes: Envelope[], cycles: Map<string, Cycle>) {
  return envelopes
    .map((envelope) => ({ envelope, cycle: cycles.get(envelope.id)! }))
    .filter(({ cycle }) => cycle.startedWith > 0 || cycle.spent > 0)
    .sort(
      (a, b) =>
        Math.min(0, remaining(a.envelope)) - Math.min(0, remaining(b.envelope)) ||
        usedShare(b.cycle) - usedShare(a.cycle),
    );
}
