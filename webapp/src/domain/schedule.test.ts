import { describe, expect, it } from "vitest";
import { cadenceOf, next30Days, nextDue, previewSplit } from "./schedule";
import type { ScheduledItem, SplitRule } from "./types";

const item = (amount: number, cadence: string, nextDate: string): ScheduledItem => ({
  id: `${amount}-${nextDate}`,
  envelopeId: null,
  name: "Item",
  amount,
  cadence,
  nextDate,
  anchorDay: Number(nextDate.slice(8)),
  split: new Map(),
});
const fixed = (amount: number): SplitRule => ({ kind: "fixed", amount });
const percent = (value: number): SplitRule => ({ kind: "percent", percent: value });
const preview = (amount: number, split: Record<string, SplitRule>) => {
  const { shares, ...rest } = previewSplit(amount, new Map(Object.entries(split)));
  return { shares: Object.fromEntries(shares), ...rest };
};

describe("the next due date", () => {
  it("steps by days for weekly and fortnightly", () => {
    expect(nextDue("2026-12-28", "Weekly", 28)).toBe("2027-01-04");
    expect(nextDue("2026-10-25", "Every 2 weeks", 25)).toBe("2026-11-08");
  });

  it("comes back to the 31st after a shorter month", () => {
    expect(nextDue("2027-01-31", "Monthly", 31)).toBe("2027-02-28");
    expect(nextDue("2027-02-28", "Monthly", 31)).toBe("2027-03-31");
  });

  it("crosses years and leap days", () => {
    expect(nextDue("2026-11-30", "Quarterly", 30)).toBe("2027-02-28");
    expect(nextDue("2028-02-29", "Yearly", 29)).toBe("2029-02-28");
  });

  it("treats a cadence it doesn't know as monthly, like the database", () => {
    expect(cadenceOf("every 2 WEEKS")).toBe("Every 2 weeks");
    expect(cadenceOf("Fortnightly")).toBe("Monthly");
  });
});

it("counts every occurrence in the next 30 days, and nothing after", () => {
  const items = [
    item(100_00, "Weekly", "2026-12-28"), // Dec 28, Jan 4, 11, 18, 25
    item(-50_00, "Monthly", "2027-01-27"), // the last day counted
    item(-7_00, "Monthly", "2027-01-28"),
    item(-900_00, "Yearly", "2027-11-01"),
  ];
  expect(next30Days(items, "2026-12-28")).toEqual({ in: 500_00, out: 50_00 });
});

describe("a paycheck's split", () => {
  it("takes fixed shares first, then percentages of the rest", () => {
    expect(preview(1620_00, { a: fixed(600_00), b: percent(50), c: percent(10) })).toEqual({
      shares: { a: 600_00, b: 510_00, c: 102_00 },
      unassigned: 408_00,
      scaledDown: null,
    });
  });

  it("scales fixed shares down when the paycheck is short, leaving percentages nothing", () => {
    expect(preview(500_00, { a: fixed(600_00), b: fixed(400_00), c: percent(50) })).toEqual({
      shares: { a: 300_00, b: 200_00 },
      unassigned: 0,
      scaledDown: "fixed",
    });
  });

  it("scales percentages over 100 down to what's there", () => {
    expect(preview(100_00, { a: percent(100), b: percent(100) })).toEqual({
      shares: { a: 50_00, b: 50_00 },
      unassigned: 0,
      scaledDown: "percent",
    });
  });

  it("never gives out a cent more than arrived", () => {
    expect(preview(2_00, { a: fixed(1_00), b: fixed(1_00), c: fixed(1_00) }).shares).toEqual({
      a: 67,
      b: 67,
      c: 66,
    });
  });

  it("leaves everything unallocated without rules", () => {
    expect(preview(100_00, {})).toEqual({ shares: {}, unassigned: 100_00, scaledDown: null });
  });
});
