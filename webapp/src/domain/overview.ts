import type { Cycle } from "./cycle";
import { type Cents, type Envelope, type Transaction, remaining } from "./types";

export interface Slice {
  id: string;
  name: string;
  amount: Cents;
}

/** The bar has four shades, and unallocated always takes the last. */
const GROUP_SLICES = 3;

/**
 * Where the total on hand sits: each group's envelopes, then unallocated. An
 * overspent envelope counts as empty, because its overspend already came out
 * of unallocated, so the slices always add up to the total.
 */
export function moneySplit(
  groups: { id: string; name: string; envelopes: Envelope[] }[],
  unallocated: Cents,
): Slice[] {
  const slices = groups.map(({ id, name, envelopes }) => ({
    id,
    name,
    amount: envelopes.reduce((sum, e) => sum + Math.max(0, remaining(e)), 0),
  }));
  const shown = slices.length > GROUP_SLICES ? slices.slice(0, GROUP_SLICES - 1) : slices;
  const rest = slices.slice(shown.length);
  if (rest.length > 0) {
    shown.push({ id: "rest", name: "Other", amount: rest.reduce((sum, s) => sum + s.amount, 0) });
  }
  return [...shown, { id: "unallocated", name: "Unallocated", amount: unallocated }];
}

export type Level = "over" | "low" | "fine";

const LOW = 0.15;

/** Nothing left isn't low: that's what a paid bill looks like. */
export function levelOf(cycle: Cycle): Level {
  if (cycle.remaining < 0) return "over";
  return cycle.remaining > 0 && cycle.fraction < LOW ? "low" : "fine";
}

/** Envelopes worth acting on: the most overspent first, then the emptiest. */
export function needsALook(envelopes: Envelope[], cycles: Map<string, Cycle>) {
  return envelopes
    .map((envelope) => ({ envelope, cycle: cycles.get(envelope.id)! }))
    .map((item) => ({ ...item, level: levelOf(item.cycle) }))
    .filter((item) => item.level !== "fine")
    .sort(
      (a, b) =>
        Math.min(0, a.cycle.remaining) - Math.min(0, b.cycle.remaining) ||
        a.cycle.fraction - b.cycle.fraction,
    );
}

/** When the latest paycheck that funded envelopes arrived. */
export function lastPayday(transactions: Transaction[]): number | null {
  let latest: number | null = null;
  for (const t of transactions) {
    if (t.allocations.length > 0) latest = Math.max(latest ?? -Infinity, t.at);
  }
  return latest;
}

export interface Spending {
  /** Positive. */
  out: Cents;
  refunds: Cents;
  /** What each envelope spent, net of refunds, largest first. */
  byEnvelope: { envelopeId: string | null; spent: Cents }[];
}

export function spendingSince(transactions: Transaction[], since: number): Spending {
  let out = 0;
  let refunds = 0;
  const spent = new Map<string | null, Cents>();
  for (const t of transactions) {
    if (t.at < since || (t.amount > 0 && t.envelopeId === null)) continue;
    if (t.amount < 0) out -= t.amount;
    else refunds += t.amount;
    spent.set(t.envelopeId, (spent.get(t.envelopeId) ?? 0) - t.amount);
  }
  return {
    out,
    refunds,
    byEnvelope: [...spent]
      .map(([envelopeId, amount]) => ({ envelopeId, spent: amount }))
      .filter((e) => e.spent > 0)
      .sort((a, b) => b.spent - a.spent),
  };
}
