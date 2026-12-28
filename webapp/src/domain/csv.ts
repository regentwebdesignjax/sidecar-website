import { dayOf } from "./dates";
import { envelopeLabel } from "./ledger";
import type { Envelope, Transaction } from "./types";

/**
 * A field typed by a person. One that starts like a formula gets an
 * apostrophe, or a spreadsheet would run it. Anything with a comma, quote or
 * line break is quoted.
 */
function field(text: string): string {
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /[",\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/** The iPhone app's columns, with each date as a day in the budget's zone. */
export function transactionsCsv(
  transactions: Transaction[],
  envelopes: Map<string, Envelope>,
  zone: string,
): string {
  return [
    "Date,Merchant,Note,Envelope,Amount",
    ...transactions.map((t) =>
      [
        dayOf(t.at, zone),
        field(t.name),
        field(t.note ?? ""),
        field(envelopeLabel(t, envelopes)),
        (t.amount / 100).toFixed(2),
      ].join(","),
    ),
  ].join("\n");
}
