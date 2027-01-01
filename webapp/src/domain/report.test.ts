import { describe, expect, it } from "vitest";
import { transactionsCsv } from "./csv";
import { cycles } from "./cycle";
import { search } from "./ledger";
import { checkIn, lookBacks, report } from "./report";
import type { Envelope, Transaction } from "./types";

const ZONE = "America/New_York";
/** Mon, Dec 28, 2026, 10:00 in New York. */
const NOW = Date.parse("2026-12-28T15:00:00Z");

let nextId = 0;
function txn(at: string, amount: number, over: Partial<Transaction> = {}): Transaction {
  const occurredAt = at.includes("T") ? at : `${at}T14:00:00Z`;
  return {
    id: `t${nextId++}`,
    envelopeId: "food",
    name: "Shop",
    note: null,
    amount,
    occurredAt,
    at: Date.parse(occurredAt),
    groupId: null,
    autoPosted: false,
    allocations: [],
    ...over,
  };
}
const pay = (at: string, amount: number, shares: Record<string, number> = { food: amount }) =>
  txn(at, amount, {
    envelopeId: null,
    allocations: Object.entries(shares).map(([envelopeId, share]) => ({
      envelopeId,
      amount: share,
    })),
  });
const envelope = (id: string, funded: number, spent: number): Envelope => ({
  id,
  name: id,
  iconKey: "other",
  funded,
  spent,
  groupId: null,
});
const labels = (r: ReturnType<typeof report>) => r.buckets.map((b) => b.label);
const amounts = (r: ReturnType<typeof report>) => r.buckets.map((b) => b.amount);

describe("a pay period", () => {
  it("starts at midnight on payday, even with two paychecks that day", () => {
    const r = report(
      "period",
      [
        pay("2026-12-26T17:00:00Z", 1000_00),
        pay("2026-12-26T05:10:00Z", 500_00),
        txn("2026-12-26T13:00:00Z", -20_00),
        txn("2026-12-28", -5_00),
        pay("2026-12-12", 1000_00),
        txn("2026-12-12T20:00:00Z", -50_00),
        // Later in the last period than we are in this one.
        txn("2026-12-20", -400_00),
      ],
      ZONE,
      NOW,
    );
    expect(r.title).toBe("Since Dec 26");
    expect(labels(r)).toEqual(["26", "27", "28"]);
    expect(amounts(r)).toEqual([20_00, 0, 5_00]);
    expect(r).toMatchObject({ spent: 25_00, income: 1500_00, net: 1475_00, delta: -50 });
  });

  it("uses weekly bars when it is long, and has nothing to compare the first time", () => {
    const r = report("period", [pay("2026-12-01", 100_00), txn("2026-12-09", -1_00)], ZONE, NOW);
    expect(r.buckets.map((b) => b.title)).toEqual([
      "Dec 1 to Dec 7",
      "Dec 8 to Dec 14",
      "Dec 15 to Dec 21",
      "Dec 22 to Dec 28",
    ]);
    expect(r.delta).toBeNull();
  });

  it("is the month until a paycheck has funded an envelope", () => {
    const r = report("period", [pay("2026-12-20", 100_00, {})], ZONE, NOW);
    expect(r).toMatchObject({ range: "month", title: "This month", income: 100_00 });
  });
});

describe("the calendar ranges", () => {
  it("cuts days at the budget's midnight", () => {
    const list = [
      txn("2026-12-28T04:59:00Z", -1_00), // 11:59 PM on the 27th
      txn("2026-12-28T05:00:00Z", -2_00),
      txn("2026-12-29T01:00:00Z", -4_00), // tonight
    ];
    const r = report("today", list, ZONE, NOW);
    expect(labels(r)).toEqual(["12a", "4a", "8a", "12p", "4p", "8p"]);
    expect(amounts(r)).toEqual([2_00, 0, 0, 0, 0, 4_00]);
    expect(r.buckets.findIndex((b) => b.current)).toBe(2);
    expect(r.buckets[5]!.title).toBe("8 PM to 12 AM");
    expect(amounts(report("week", list, ZONE, NOW))).toEqual([0, 0, 0, 0, 0, 1_00, 6_00]);
  });

  it("compares with the same stretch of the window before", () => {
    const list = [
      txn("2026-12-03", -30_00),
      txn("2026-11-03", -20_00),
      txn("2026-11-29", -500_00),
    ];
    expect(report("month", list, ZONE, NOW).delta).toBe(50);
  });

  it("splits three months in halves and the year in months, across a year end", () => {
    const at = Date.parse("2027-01-10T15:00:00Z");
    const list = [txn("2026-11-20", -7_00), txn("2027-01-02", -3_00)];
    const quarter = report("3m", list, ZONE, at);
    expect(labels(quarter)).toEqual(["Nov 1", "Nov 16", "Dec 1", "Dec 16", "Jan 1"]);
    expect(amounts(quarter)).toEqual([0, 7_00, 0, 0, 3_00]);
    expect(labels(report("year", list, ZONE, at))).toEqual(["Jan"]);
    expect(report("year", list, ZONE, at).spent).toBe(3_00);
  });

  it("nets refunds, leaves income out, and lists envelopes by spending", () => {
    const r = report(
      "month",
      [
        txn("2026-12-03", -30_00),
        txn("2026-12-04", 10_00),
        txn("2026-12-05", -50_00, { envelopeId: null }),
        txn("2026-12-06", 9_00, { envelopeId: "gas" }),
        txn("2026-12-07", 99_00, { envelopeId: null }),
      ],
      ZONE,
      NOW,
    );
    expect(r).toMatchObject({ spent: 61_00, income: 99_00 });
    expect(r.breakdown).toEqual([
      { envelopeId: null, spent: 50_00 },
      { envelopeId: "food", spent: 20_00 },
    ]);
  });
});

describe("looking back", () => {
  const AT = Date.parse("2027-01-01T15:00:00Z");

  it("reports a whole past month against the whole one before", () => {
    const list = [
      txn("2026-10-20", -1_00),
      txn("2026-11-30", -20_00),
      txn("2026-12-01T04:59:00Z", -20_00), // still November in New York
      txn("2026-12-31", -50_00),
      txn("2027-01-01T05:00:00Z", -999_00),
    ];
    const r = report("month:2026-12", list, ZONE, AT);
    expect(r).toMatchObject({ title: "December 2026", spent: 50_00, delta: 25, recordsStart: null });
    expect(r.comparison).toBe("vs November 2026");
    expect(r.buckets.map((b) => b.title)).toEqual([
      "Dec 1, 2026 to Dec 7, 2026",
      "Dec 8, 2026 to Dec 14, 2026",
      "Dec 15, 2026 to Dec 21, 2026",
      "Dec 22, 2026 to Dec 28, 2026",
      "Dec 29, 2026 to Dec 31, 2026",
    ]);
    expect(r.buckets.some((b) => b.current)).toBe(false);
  });

  it("reaches two full years back and no further", () => {
    const list = [
      txn("2024-12-31", -400_00),
      txn("2025-01-01", -1_00),
      txn("2026-06-15", -2_00),
      txn("2027-01-01", -4_00),
    ];
    const r = report("24m", list, ZONE, AT);
    expect(r).toMatchObject({ spent: 7_00, delta: null });
    expect(r.buckets).toHaveLength(25);
    expect(r.buckets[0]!.title).toBe("January 2025");
    expect(report("12m", list, ZONE, AT)).toMatchObject({ spent: 6_00 });
    const year = report("year:2025", list, ZONE, AT);
    expect(year).toMatchObject({ title: "2025", spent: 1_00 });
    expect(year.buckets).toHaveLength(12);

    const { months, years } = lookBacks(list, ZONE, AT);
    expect(months).toHaveLength(24);
    expect(months.at(-1)).toEqual({ id: "month:2025-01", label: "January 2025" });
    expect(years.map((y) => y.label)).toEqual(["2026", "2025"]);
  });

  it("offers only months with records, and doesn't compare with a part month", () => {
    const list = [txn("2026-11-20", -10_00), txn("2026-12-05", -90_00)];
    expect(lookBacks(list, ZONE, AT)).toEqual({
      months: [
        { id: "month:2026-12", label: "December 2026" },
        { id: "month:2026-11", label: "November 2026" },
      ],
      years: [{ id: "year:2026", label: "2026" }],
    });
    expect(lookBacks([], ZONE, AT)).toEqual({ months: [], years: [] });
    expect(report("month:2026-12", list, ZONE, AT).delta).toBeNull();
    expect(report("12m", list, ZONE, AT).recordsStart).toBe("2026-11-20");
  });

  it("adds up only what a search matches, by part for a split", () => {
    const envelopes = new Map(
      ["Groceries", "Gas"].map((id) => [id, envelope(id, 0, 0)] as const),
    );
    const list = [
      txn("2026-12-20", -30_00, { name: "Target", envelopeId: "Groceries", groupId: "g" }),
      txn("2026-12-20", -70_00, { name: "Target", envelopeId: "Gas", groupId: "g" }),
      pay("2026-12-19", 500_00, { Gas: 500_00 }),
      txn("2026-12-18", -5_00, { name: "Shell", envelopeId: "Gas" }),
    ];
    const spentOn = (query: string) => {
      const counted = search(query, list, envelopes).flatMap((e) => e.parts);
      return report("period", list, ZONE, AT, counted);
    };
    // Still the pay period, though the paycheck itself doesn't match.
    expect(spentOn("groceries")).toMatchObject({ range: "period", spent: 30_00 });
    expect(spentOn("target").spent).toBe(100_00);
    expect(spentOn("100").spent).toBe(100_00);
    expect(search("gas", list, envelopes).map((e) => e.total)).toEqual([-70_00, -5_00]);
  });
});

it("checks in on overspent envelopes first, then the most used", () => {
  const list = [
    envelope("fine", 100_00, 10_00),
    envelope("over", 100_00, 130_00),
    envelope("worse", 100_00, 190_00),
    envelope("empty", 0, 0),
    envelope("used", 100_00, 90_00),
  ];
  const names = checkIn(list, cycles(list, [], [])).map((c) => c.envelope.name);
  expect(names).toEqual(["worse", "over", "used", "fine"]);
});

it("exports a spreadsheet that can't be split or run by what was typed", () => {
  const envelopes = new Map([["food", envelope("food", 0, 0)]]);
  const csv = transactionsCsv(
    [
      // 10 PM on the 27th in New York.
      txn("2026-12-28T03:00:00Z", -84_20, { name: "Smith, Jones", note: 'the "good" one' }),
      txn("2026-12-01", 5, { envelopeId: null, name: "=HYPERLINK(1)", note: "two\nlines" }),
    ],
    envelopes,
    ZONE,
  );
  expect(csv).toBe(
    [
      "Date,Merchant,Note,Envelope,Amount",
      '2026-12-27,"Smith, Jones","the ""good"" one",food,-84.20',
      `2026-12-01,'=HYPERLINK(1),"two\nlines",Income,0.05`,
    ].join("\n"),
  );
});
