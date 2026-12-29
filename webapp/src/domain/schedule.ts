import { type Day, addDays, shortDay, weekday } from "./dates";
import type { Cents, ScheduledItem, SplitRule } from "./types";

/**
 * Scheduled paychecks and bills, by the rules the database posts them with
 * (next_schedule_date and post_scheduled in the iPhone app's migrations).
 */

/** The only cadences the database knows; it treats anything else as monthly. */
export const CADENCES = ["Weekly", "Every 2 weeks", "Monthly", "Quarterly", "Yearly"] as const;
export type Cadence = (typeof CADENCES)[number];

export const cadenceOf = (saved: string): Cadence =>
  CADENCES.find((c) => c.toLowerCase() === saved.toLowerCase()) ?? "Monthly";

/**
 * The occurrence after this one. Months land on the anchor day, or on the last
 * day of a shorter month, so a bill due on the 31st comes back to the 31st.
 */
export function nextDue(from: Day, cadence: string, anchorDay: number): Day {
  const every = cadenceOf(cadence);
  if (every === "Weekly") return addDays(from, 7);
  if (every === "Every 2 weeks") return addDays(from, 14);
  const months = every === "Quarterly" ? 3 : every === "Yearly" ? 12 : 1;
  const year = Number(from.slice(0, 4));
  const month = Number(from.slice(5, 7)) - 1 + months;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month, Math.min(anchorDay, lastDay))).toISOString().slice(0, 10);
}

export interface Occurrence {
  item: ScheduledItem;
  day: Day;
  /** The one the database posts next. Later ones only exist once it has. */
  next: boolean;
}

const AHEAD = 30;

/** The last day the 30-day outlook covers. */
export const horizon = (today: Day): Day => addDays(today, AHEAD);

/** Everything due in the next 30 days, soonest first, counting every repeat. */
export function occurrences(items: ScheduledItem[], today: Day): Occurrence[] {
  const end = horizon(today);
  const due: Occurrence[] = [];
  for (const item of items) {
    let day = item.nextDate;
    // Bounded, so a date left far in the past can't run away.
    for (let count = 0; day <= end && count < 10; count++) {
      due.push({ item, day, next: count === 0 });
      day = nextDue(day, item.cadence, item.anchorDay);
    }
  }
  return due.sort((a, b) => a.day.localeCompare(b.day));
}

/** Money due in and out over the next 30 days. */
export function next30Days(items: ScheduledItem[], today: Day): { in: Cents; out: Cents } {
  const total = { in: 0, out: 0 };
  for (const { item } of occurrences(items, today)) {
    if (item.amount > 0) total.in += item.amount;
    else total.out -= item.amount;
  }
  return total;
}

export interface Step {
  day: Day;
  /** Days from today, 0 for today and for anything overdue. */
  offset: number;
  /** What arrives that day, bills aside. */
  paid: Cents;
  /** On hand once the day is over. */
  balance: Cents;
}

/** How the money on hand moves over the next 30 days if nothing else is spent. */
export function outlook(balance: Cents, items: ScheduledItem[], today: Day): Step[] {
  const steps: Step[] = [];
  let running = balance;
  for (const { item, day } of occurrences(items, today)) {
    const on = day < today ? today : day;
    running += item.amount;
    const paid = Math.max(0, item.amount);
    const last = steps.at(-1);
    if (last?.day === on) {
      last.balance = running;
      last.paid += paid;
    } else {
      const offset = (Date.parse(on) - Date.parse(today)) / 86_400_000;
      steps.push({ day: on, offset, paid, balance: running });
    }
  }
  return steps;
}

/**
 * The schedule as a list to read down: this week, next week, then the rest.
 * Anything first due after the 30 days still shows, so it can be changed.
 */
export function agenda(items: ScheduledItem[], today: Day) {
  const end = horizon(today);
  const later = items
    .filter((item) => item.nextDate > end)
    .map((item): Occurrence => ({ item, day: item.nextDate, next: true }))
    .sort((a, b) => a.day.localeCompare(b.day));
  const all = [...occurrences(items, today), ...later];
  const saturday = addDays(today, 6 - new Date(`${today}T00:00:00Z`).getUTCDay());
  const following = addDays(saturday, 7);
  return [
    { title: "This week", from: today, to: saturday, due: all.filter((o) => o.day <= saturday) },
    {
      title: "Next week",
      from: addDays(saturday, 1),
      to: following,
      due: all.filter((o) => o.day > saturday && o.day <= following),
    },
    { title: "Later", from: null, to: null, due: all.filter((o) => o.day > following) },
  ].filter((group) => group.due.length > 0);
}

/** `Rent goes out Friday. Payday is Saturday.`, or null with nothing near. */
export function comingUp(items: ScheduledItem[], today: Day): string | null {
  const due = occurrences(items, today);
  const on = (day: Day) => {
    if (day <= today) return "today";
    if (day === addDays(today, 1)) return "tomorrow";
    return day < addDays(today, 7) ? weekday(day, "long") : `on ${shortDay(day, day)}`;
  };
  const bills = due.filter((o) => o.item.amount < 0 && o.day < addDays(today, 7));
  const first = bills.filter((o) => o.day === bills[0]!.day);
  const payday = due.find((o) => o.item.amount > 0);
  const parts = [];
  if (first.length === 1) parts.push(`${first[0]!.item.name} goes out ${on(first[0]!.day)}.`);
  if (first.length > 1) parts.push(`${first.length} bills go out ${on(first[0]!.day)}.`);
  if (payday) parts.push(`Payday is ${on(payday.day)}.`);
  return parts.join(" ") || null;
}

export interface SplitPreview {
  /** What each envelope gets. Those that get nothing are left out. */
  shares: Map<string, Cents>;
  unassigned: Cents;
  /** The fixed shares, or the percentages, ask for more than there is. */
  scaledDown: "fixed" | "percent" | null;
}

/**
 * Where a paycheck will land: fixed shares first, then percentages of what
 * they leave, each scaled down evenly if it asks for too much. Shares are
 * rounded in the database's order, so the odd cent falls where it will.
 */
export function previewSplit(amount: Cents, split: ReadonlyMap<string, SplitRule>): SplitPreview {
  const fixed: [string, Cents][] = [];
  /** In thousandths of a percent, the finest the database keeps. */
  const percents: [string, number][] = [];
  for (const [id, rule] of split) {
    if (rule.kind === "fixed") fixed.push([id, rule.amount]);
    else percents.push([id, Math.round(rule.percent * 1000)]);
  }
  const sum = (rules: [string, number][]) => rules.reduce((total, [, value]) => total + value, 0);
  const byId = (a: [string, number], b: [string, number]) => (a[0] < b[0] ? -1 : 1);
  const fixedTotal = sum(fixed);
  const percentTotal = sum(percents);
  const remainder = Math.max(0, amount - fixedTotal);

  const shares = new Map<string, Cents>();
  let left = amount;
  const give = (id: string, wanted: number) => {
    const share = Math.min(Math.round(wanted), left);
    if (share <= 0) return;
    shares.set(id, share);
    left -= share;
  };
  for (const [id, value] of fixed.sort(byId)) {
    give(id, fixedTotal > amount ? (value * amount) / fixedTotal : value);
  }
  for (const [id, value] of percents.sort(byId)) {
    give(id, (remainder * value) / Math.max(100_000, percentTotal));
  }
  return {
    shares,
    unassigned: left,
    scaledDown: fixedTotal > amount ? "fixed" : percentTotal > 100_000 ? "percent" : null,
  };
}
