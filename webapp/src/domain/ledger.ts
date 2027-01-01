import { type Day, dayOf } from "./dates";
import { type Cents, type Envelope, type Transaction } from "./types";

/** A line in the ledger: one transaction, or every part of a split purchase. */
export interface Entry {
  id: string;
  name: string;
  total: Cents;
  at: number;
  parts: Transaction[];
}

export interface LedgerDay {
  day: Day;
  /** What the budget held at the end of that day. */
  balance: Cents;
  entries: Entry[];
}

export type Direction = "all" | "out" | "in";

/** Collapses split siblings into one entry, preserving order. */
export function entriesFrom(transactions: Transaction[]): Entry[] {
  const groups = new Map<string, Transaction[]>();
  for (const t of transactions) {
    if (!t.groupId) continue;
    const parts = groups.get(t.groupId);
    if (parts) parts.push(t);
    else groups.set(t.groupId, [t]);
  }

  const result: Entry[] = [];
  const seen = new Set<string>();
  for (const t of transactions) {
    if (t.groupId && seen.has(t.groupId)) continue;
    if (t.groupId) seen.add(t.groupId);
    const parts = t.groupId ? groups.get(t.groupId)! : [t];
    result.push({
      // A split whose other parts were deleted is just one purchase now.
      id: parts.length > 1 ? t.groupId! : t.id,
      name: t.name,
      total: parts.reduce((sum, part) => sum + part.amount, 0),
      at: t.at,
      parts,
    });
  }
  return result;
}

/** Money out whose envelope was deleted has none, and isn't income. */
export function envelopeLabel(t: Transaction, envelopes: Map<string, Envelope>): string {
  if (t.envelopeId === null) return t.amount < 0 ? "No envelope" : "Income";
  return envelopes.get(t.envelopeId)?.name ?? "Unallocated";
}

const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

/**
 * Every word has to turn up somewhere in the entry: merchant, note or
 * envelope, ignoring case and accents. A word that reads as a number also
 * matches an amount: "84" finds $84.20 but not $840. Ported from the iPhone
 * app's LedgerSearch.
 */
export function matcher(
  query: string,
  envelopes: Map<string, Envelope>,
): (entry: Entry) => boolean {
  const terms = query.split(/\s+/).filter(Boolean).map(fold);
  if (terms.length === 0) return () => true;

  return (entry) => {
    const text = fold(
      entry.parts.flatMap((p) => [p.name, p.note ?? "", envelopeLabel(p, envelopes)]).join(" "),
    );
    const amounts = [entry.total, ...entry.parts.map((p) => p.amount)].map((c) =>
      (Math.abs(c) / 100).toFixed(2),
    );
    return terms.every((term) => {
      if (text.includes(term)) return true;
      const number = term.replace(/[$,+-]/g, "");
      if (!/^\d*\.?\d*$/.test(number) || !/\d/.test(number)) return false;
      return amounts.some((a) => a.startsWith(number.includes(".") ? number : `${number}.`));
    });
  };
}

/**
 * What a search turns up for a report. A split counts only the parts that
 * match, so "groceries" doesn't add up the rest of that receipt, unless it
 * took the parts together to match.
 */
export function search(
  query: string,
  transactions: Transaction[],
  envelopes: Map<string, Envelope>,
): Entry[] {
  const matches = matcher(query, envelopes);
  return entriesFrom(transactions).flatMap((entry) => {
    if (!matches(entry)) return [];
    const parts = entry.parts.filter((part) =>
      matches({ ...entry, total: part.amount, parts: [part] }),
    );
    if (parts.length === 0) return [entry];
    return [{ ...entry, parts, total: parts.reduce((sum, part) => sum + part.amount, 0) }];
  });
}

export interface LedgerFilter {
  direction: Direction;
  envelopeId: string | null;
  query: string;
}

/**
 * Entries by day with the balance at each day's end.
 *
 * Balances are walked over the whole ledger and only then are entries left
 * out, so a day's figure is what the budget really held that evening whatever
 * is being searched for.
 */
export function ledgerDays(
  transactions: Transaction[],
  balance: Cents,
  envelopes: Map<string, Envelope>,
  filter: LedgerFilter,
  zone: string,
): LedgerDay[] {
  const matches = matcher(filter.query, envelopes);
  const days = new Map<Day, LedgerDay>();
  let running = balance;

  for (const entry of entriesFrom(transactions)) {
    const day = dayOf(entry.at, zone);
    let group = days.get(day);
    if (!group) {
      group = { day, balance: running, entries: [] };
      days.set(day, group);
    }
    running -= entry.total;

    if (filter.direction === "in" && entry.total <= 0) continue;
    if (filter.direction === "out" && entry.total >= 0) continue;
    if (
      filter.envelopeId &&
      !entry.parts.some(
        (p) =>
          p.envelopeId === filter.envelopeId ||
          p.allocations.some((a) => a.envelopeId === filter.envelopeId),
      )
    )
      continue;
    if (!matches(entry)) continue;
    group.entries.push(entry);
  }

  return [...days.values()].filter((d) => d.entries.length > 0);
}

/** Spending this calendar month, net of refunds, never below zero. */
export function spentThisMonth(transactions: Transaction[], zone: string, now: number): Cents {
  const month = dayOf(now, zone).slice(0, 7);
  let spent = 0;
  for (const t of transactions) {
    if (t.amount > 0 && t.envelopeId === null) continue;
    if (dayOf(t.at, zone).startsWith(month)) spent -= t.amount;
  }
  return Math.max(0, spent);
}
