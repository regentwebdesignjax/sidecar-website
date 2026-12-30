/**
 * The budget as the screens use it, mirroring the iPhone app's Models.swift.
 *
 * Money is held in whole cents. The database stores numeric(12,2), so cents
 * are exact, and sums can't pick up floating-point noise.
 */
export type Cents = number;

export type Role = "owner" | "editor" | "viewer";

export interface Envelope {
  id: string;
  name: string;
  iconKey: string;
  /** Lifetime total put in. Grows with every paycheck; not for display. */
  funded: Cents;
  /** Lifetime total spent, net of refunds. Not for display either. */
  spent: Cents;
  groupId: string | null;
}

export interface EnvelopeGroup {
  id: string;
  name: string;
}

export interface Allocation {
  envelopeId: string;
  amount: Cents;
}

export interface Transaction {
  id: string;
  envelopeId: string | null;
  /** The merchant, or whoever paid for income and refunds. */
  name: string;
  note: string | null;
  /** Signed: negative is money out. */
  amount: Cents;
  /** Exactly as the database sent it, so an edit that leaves the date alone writes it back unchanged. */
  occurredAt: string;
  /** The same instant in milliseconds, for sorting and windows. */
  at: number;
  /** Shared by every part of a split purchase. */
  groupId: string | null;
  autoPosted: boolean;
  /** Where a posted paycheck went, recorded when it posted. Largest first. */
  allocations: Allocation[];
}

/** One Move funds. Null on either side means unallocated. */
export interface Transfer {
  id: string;
  from: string | null;
  to: string | null;
  amount: Cents;
  at: number;
  kind: "move" | "opening";
}

/** One envelope's share of a paycheck: so many cents, or a percentage of what the fixed shares leave. */
export type SplitRule =
  | { kind: "fixed"; amount: Cents }
  | { kind: "percent"; percent: number };

export interface ScheduledItem {
  id: string;
  /** Null for income, or a bill whose envelope was deleted. */
  envelopeId: string | null;
  name: string;
  /** Signed: a paycheck is positive. */
  amount: Cents;
  cadence: string;
  /** A calendar day, `YYYY-MM-DD`, as the database holds it. */
  nextDate: string;
  /** The day of the month it was set for, kept through shorter months. */
  anchorDay: number;
  /** By envelope, for paychecks. */
  split: Map<string, SplitRule>;
}

export interface Summary {
  balance: Cents;
  unallocated: Cents;
  /** What the budget began with, before any entry. */
  startingBalance: Cents;
}

export interface Membership {
  id: string;
  name: string;
  role: Role;
}

/** Someone on the budget, or an invite nobody has used yet. */
export type Person =
  | { pending: false; id: string; name: string; email: string; role: Role }
  /** The code is null for a viewer, who could use it to give themselves more access. */
  | { pending: true; email: string; role: Role; code: string | null };

export interface Profile {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  theme: "light" | "dark";
}

/**
 * expense  money out of an envelope
 * refund   money back into the envelope it was spent from
 * income   money in, landing in unallocated
 */
export type EntryKind = "expense" | "refund" | "income";

export function kindOf(t: Pick<Transaction, "amount" | "envelopeId">): EntryKind {
  if (t.amount < 0) return "expense";
  return t.envelopeId === null ? "income" : "refund";
}

export const remaining = (e: Envelope): Cents => e.funded - e.spent;
