import type { Cents } from "./types";

const digits = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** `$1,234.56` / `-$84.20`: the minus sits outside the dollar sign. */
export function money(cents: Cents): string {
  return (cents < 0 ? "-$" : "$") + digits.format(Math.abs(cents) / 100);
}

/** `$600`, or `$81.65` when there are cents to show. */
export const shortMoney = (cents: Cents): string => money(cents).replace(/\.00$/, "");

/** Money in gets a plus: `+$1,620.00`. */
export function signedMoney(cents: Cents): string {
  return (cents > 0 ? "+" : "") + money(cents);
}

/** A numeric(12,2) from the API, which may arrive as a number or a string. */
export function toCents(value: number | string): Cents {
  const cents = Math.round(Number(value) * 100);
  return cents === 0 ? 0 : cents;
}

export const fromCents = (cents: Cents): number => cents / 100;

/**
 * Cleans what's typed into an amount, by the iPhone app's rules
 * (AmountEntry.sanitize): digits and one decimal point, at most eight whole
 * digits and two places. Only the last separator can be the decimal point,
 * and not when exactly three digits follow it: that's grouping, as in "1,234".
 */
export function sanitizeAmount(input: string): string {
  const kept = [...input].filter((ch) => /[0-9.,]/.test(ch));
  const isSeparator = (ch: string) => ch === "." || ch === ",";
  const last = kept.findLastIndex(isSeparator);

  let decimalIndex = -1;
  if (last >= 0) {
    const after = kept.length - last - 1;
    const isOnly = kept.findIndex(isSeparator) === last;
    if (after === 0 ? isOnly : after !== 3) decimalIndex = last;
  }

  let whole = "";
  let fraction: string | null = null;
  kept.forEach((ch, index) => {
    if (index === decimalIndex) fraction = "";
    else if (isSeparator(ch)) return;
    else if (fraction !== null) {
      if (fraction.length < 2) fraction += ch;
    } else if (whole.length < 8) whole += ch;
  });

  whole = whole.replace(/^0+(?=\d)/, "");
  if (whole === "" && fraction !== null) whole = "0";
  return fraction === null ? whole : `${whole}.${fraction}`;
}

/**
 * What a field holds after an edit. A third decimal place or a second
 * separator typed at the end is refused, rather than re-read as grouping
 * ("12.34" then "5" isn't 12,345).
 */
export function editAmount(old: string, next: string): string {
  const dot = old.indexOf(".");
  if (dot >= 0 && next.length === old.length + 1 && next.startsWith(old)) {
    if (/[.,]$/.test(next) || old.length - dot - 1 >= 2) return old;
  }
  return sanitizeAmount(next);
}

export const parseAmount = (raw: string): Cents => (raw === "" ? 0 : toCents(raw));

/** `84.20` or `84`, for filling a field from a stored value. */
export function amountText(cents: Cents): string {
  if (cents === 0) return "";
  return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2);
}
