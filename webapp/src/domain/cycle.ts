import { type Cents, type Envelope, type Transaction, type Transfer, remaining } from "./types";

/**
 * An envelope measured from its last refill rather than from the day it was
 * created. Ported from EnvelopeCycle in the iPhone app's Models.swift; the
 * two must agree, since they answer the same question on two screens.
 *
 *   start        the latest paycheck that funded this envelope, or if none
 *                ever has, the budget's latest paycheck; null without either
 *   added        paycheck shares and moves in, less moves out, since start
 *   spent        spending since start, net of refunds, never below zero
 *   startedWith  remaining + spent
 *   carriedOver  startedWith - added
 */
export interface Cycle {
  start: number | null;
  added: Cents;
  spent: Cents;
  remaining: Cents;
  startedWith: Cents;
  carriedOver: Cents;
  /** Share still unspent, 0 to 1. */
  fraction: number;
}

function cycle(start: number | null, added: Cents, spent: Cents, left: Cents): Cycle {
  const startedWith = left + spent;
  return {
    start,
    added,
    spent,
    remaining: left,
    startedWith,
    carriedOver: startedWith - added,
    fraction: startedWith > 0 ? Math.min(1, Math.max(0, left / startedWith)) : 0,
  };
}

export function cycles(
  envelopes: Envelope[],
  transactions: Transaction[],
  transfers: Transfer[],
): Map<string, Cycle> {
  const paychecks = transactions.filter((t) => t.allocations.length > 0);
  let lastPaycheck: number | null = null;
  const lastRefill = new Map<string, number>();
  for (const paycheck of paychecks) {
    lastPaycheck = Math.max(lastPaycheck ?? -Infinity, paycheck.at);
    for (const share of paycheck.allocations) {
      lastRefill.set(
        share.envelopeId,
        Math.max(lastRefill.get(share.envelopeId) ?? -Infinity, paycheck.at),
      );
    }
  }

  return new Map(
    envelopes.map((envelope) => {
      const { id } = envelope;
      const start = lastRefill.get(id) ?? lastPaycheck;
      if (start === null) {
        return [id, cycle(null, envelope.funded, envelope.spent, remaining(envelope))];
      }

      let added = 0;
      for (const paycheck of paychecks) {
        if (paycheck.at < start) continue;
        for (const share of paycheck.allocations) if (share.envelopeId === id) added += share.amount;
      }
      for (const move of transfers) {
        if (move.at < start) continue;
        if (move.to === id) added += move.amount;
        else if (move.from === id) added -= move.amount;
      }
      let spent = 0;
      for (const t of transactions) if (t.envelopeId === id && t.at >= start) spent -= t.amount;

      return [id, cycle(start, added, Math.max(0, spent), remaining(envelope))];
    }),
  );
}

/**
 * Unallocated once a move lands. Only money sitting in an envelope counts as
 * allocated, so filling an overspent envelope's hole leaves unallocated where
 * it was: the overspend already came out of it.
 */
export function unallocatedAfter(
  unallocated: Cents,
  moves: { from: Envelope | null; to: Envelope | null; amount: Cents }[],
): Cents {
  const start = new Map<string, Cents>();
  const now = new Map<string, Cents>();
  const shift = (envelope: Envelope | null, by: Cents) => {
    if (!envelope) return;
    start.set(envelope.id, remaining(envelope));
    now.set(envelope.id, (now.get(envelope.id) ?? remaining(envelope)) + by);
  };
  for (const { from, to, amount } of moves) {
    shift(from, -amount);
    shift(to, amount);
  }
  let change = 0;
  for (const [id, after] of now) change += Math.max(0, after) - Math.max(0, start.get(id)!);
  return unallocated - change;
}
