import { type Day, addDays } from "./dates";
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

/** Money due in and out over the next 30 days, counting every occurrence. */
export function next30Days(items: ScheduledItem[], today: Day): { in: Cents; out: Cents } {
  const end = addDays(today, 30);
  const total = { in: 0, out: 0 };
  for (const item of items) {
    let day = item.nextDate;
    // Bounded, so a date left far in the past can't run away.
    for (let count = 0; day <= end && count < 10; count++) {
      if (item.amount > 0) total.in += item.amount;
      else total.out -= item.amount;
      day = nextDue(day, item.cadence, item.anchorDay);
    }
  }
  return total;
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
