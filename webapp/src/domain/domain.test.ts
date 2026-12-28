import { describe, expect, it } from "vitest";
import { cycles, unallocatedAfter } from "./cycle";
import { dayLabel, dayOf, instantOn, occurredAtFor } from "./dates";
import { type LedgerFilter, entriesFrom, ledgerDays, spentThisMonth } from "./ledger";
import { editAmount, money, parseAmount, sanitizeAmount, signedMoney } from "./money";
import { lastPayday, moneySplit, needsALook, spendingSince } from "./overview";
import { passwordProblem } from "./password";
import type { Envelope, Transaction, Transfer } from "./types";

const ZONE = "America/New_York";

let nextId = 0;
function txn(at: string, amount: number, over: Partial<Transaction> = {}): Transaction {
  const occurredAt = at.includes("T") ? at : `${at}T16:00:00Z`;
  return {
    id: `t${nextId++}`,
    envelopeId: null,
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
const paycheck = (at: string, shares: Record<string, number>) =>
  txn(at, 162_000, {
    name: "Paycheck",
    allocations: Object.entries(shares).map(([envelopeId, amount]) => ({ envelopeId, amount })),
  });
const envelope = (id: string, funded: number, spent: number): Envelope => ({
  id,
  name: id,
  iconKey: "other",
  funded,
  spent,
  groupId: null,
});
const move = (at: string, from: string | null, to: string | null, amount: number): Transfer => ({
  id: `m${nextId++}`,
  from,
  to,
  amount,
  at: Date.parse(`${at}T16:00:00Z`),
  kind: "move",
});

describe("money", () => {
  it("puts the minus outside the dollar sign", () => {
    expect(money(-8420)).toBe("-$84.20");
    expect(money(123456)).toBe("$1,234.56");
    expect(signedMoney(162000)).toBe("+$1,620.00");
    expect(signedMoney(0)).toBe("$0.00");
  });

  it("reads typed and pasted amounts the way the phone does", () => {
    const cases: [string, string][] = [
      ["$1,234.56", "1234.56"],
      ["1.234,56", "1234.56"],
      ["1,234", "1234"],
      ["12,5", "12.5"],
      ["12.", "12."],
      [".5", "0.5"],
      ["007", "7"],
      ["123456789", "12345678"],
      ["1.999,999", "1999999"],
      ["abc", ""],
    ];
    for (const [typed, held] of cases) expect(sanitizeAmount(typed), typed).toBe(held);
  });

  it("refuses a third decimal place instead of reading it as grouping", () => {
    expect(editAmount("12.34", "12.345")).toBe("12.34");
    expect(editAmount("12.3", "12.3.")).toBe("12.3");
    expect(editAmount("12.3", "12.34")).toBe("12.34");
  });

  it("holds exact cents", () => {
    expect(parseAmount("1.15")).toBe(115);
    expect(parseAmount("12.")).toBe(1200);
    expect(parseAmount("")).toBe(0);
  });
});

describe("days", () => {
  it("follow the budget's zone, not the browser's", () => {
    // 11:30pm in New York is already tomorrow in UTC.
    expect(dayOf(Date.parse("2026-10-02T03:30:00Z"), ZONE)).toBe("2026-10-01");
    expect(dayOf(Date.parse("2026-10-02T04:00:00Z"), ZONE)).toBe("2026-10-02");
  });

  it("find midday on both sides of a clock change", () => {
    expect(new Date(instantOn("2026-10-31", 12, ZONE)).toISOString()).toBe("2026-10-31T16:00:00.000Z");
    expect(new Date(instantOn("2026-11-01", 12, ZONE)).toISOString()).toBe("2026-11-01T17:00:00.000Z");
  });

  it("save now for today and midday for an earlier day", () => {
    const now = Date.parse("2026-10-05T14:20:00Z");
    expect(occurredAtFor("2026-10-05", ZONE, now)).toBe("2026-10-05T14:20:00.000Z");
    expect(occurredAtFor("2026-10-03", ZONE, now)).toBe("2026-10-03T16:00:00.000Z");
  });

  it("are named", () => {
    expect(dayLabel("2026-03-01", "2026-03-01")).toBe("Today");
    expect(dayLabel("2026-02-28", "2026-03-01")).toBe("Yesterday");
    expect(dayLabel("2026-01-09", "2026-03-01")).toBe("Jan 9");
    expect(dayLabel("2025-12-31", "2026-03-01")).toBe("Dec 31, 2025");
  });
});

describe("envelope cycle", () => {
  it("measures from the last paycheck that funded the envelope", () => {
    // Funded 300 + 300, spent 295 before the second paycheck and 40 after.
    const transactions = [
      txn("2026-10-20", -4000, { envelopeId: "food" }),
      paycheck("2026-10-15", { food: 30000 }),
      txn("2026-10-10", -29500, { envelopeId: "food" }),
      paycheck("2026-10-01", { food: 30000 }),
    ];
    const c = cycles([envelope("food", 60000, 33500)], transactions, []).get("food")!;
    expect(c).toMatchObject({
      start: Date.parse("2026-10-15T16:00:00Z"),
      added: 30000,
      spent: 4000,
      remaining: 26500,
      startedWith: 30500,
      carriedOver: 500,
    });
    expect(c.fraction).toBeCloseTo(0.8689, 3);
  });

  it("falls back to the budget's latest paycheck, then to the beginning", () => {
    const fun = envelope("fun", 5000, 1000);
    const spend = txn("2026-10-02", -1000, { envelopeId: "fun" });
    const moved = move("2026-10-16", null, "fun", 5000);
    const other = paycheck("2026-10-15", { food: 30000 });
    expect(cycles([fun], [other, spend], [moved]).get("fun")).toMatchObject({
      start: other.at,
      added: 5000,
      spent: 0,
      carriedOver: -1000,
    });
    expect(cycles([fun], [spend], [moved]).get("fun")).toMatchObject({
      start: null,
      added: 5000,
      spent: 1000,
      startedWith: 5000,
    });
  });

  it("counts moves both ways and never shows negative spending", () => {
    const transactions = [
      txn("2026-10-17", 5000, { envelopeId: "food" }),
      paycheck("2026-10-15", { food: 10000 }),
    ];
    const moves = [move("2026-10-16", "food", "fun", 2000), move("2026-10-16", "fun", "food", 500)];
    expect(cycles([envelope("food", 8500, -5000)], transactions, moves).get("food")).toMatchObject({
      added: 8500,
      spent: 0,
      startedWith: 13500,
    });
  });
});

describe("what a move leaves unallocated", () => {
  const food = envelope("food", 10000, 0);
  const overspent = envelope("fun", 0, 5000);

  it("falls by what lands in an envelope", () => {
    expect(unallocatedAfter(20000, [{ from: null, to: food, amount: 3000 }])).toBe(17000);
    expect(unallocatedAfter(20000, [{ from: food, to: null, amount: 3000 }])).toBe(23000);
  });

  it("doesn't change while an overspent envelope's hole is filling", () => {
    expect(unallocatedAfter(20000, [{ from: null, to: overspent, amount: 5000 }])).toBe(20000);
    expect(unallocatedAfter(20000, [{ from: null, to: overspent, amount: 6000 }])).toBe(19000);
  });

  it("adds up over several moves", () => {
    expect(
      unallocatedAfter(20000, [
        { from: null, to: food, amount: 3000 },
        { from: null, to: overspent, amount: 6000 },
      ]),
    ).toBe(16000);
  });
});

describe("ledger", () => {
  const food = envelope("food", 0, 0);
  const kids = envelope("kids", 0, 0);
  const envelopes = new Map([
    ["food", { ...food, name: "Groceries" }],
    ["kids", { ...kids, name: "Kids" }],
  ]);
  const transactions = [
    txn("2026-10-03", -8420, { envelopeId: "food", name: "Café Luna", note: "birthday" }),
    txn("2026-10-02", -3000, { envelopeId: "food", name: "Costco", groupId: "g" }),
    txn("2026-10-02", -2000, { envelopeId: "kids", name: "Costco", groupId: "g" }),
    txn("2026-10-02", 100000, { name: "Pay" }),
    txn("2026-10-01", -84000, { name: "Rent" }),
  ];
  const all: LedgerFilter = { direction: "all", envelopeId: null, query: "" };
  const names = (filter: Partial<LedgerFilter>) =>
    ledgerDays(transactions, 50000, envelopes, { ...all, ...filter }, ZONE).flatMap((d) =>
      d.entries.map((e) => e.name),
    );

  it("shows a split once, with its total", () => {
    const split = entriesFrom(transactions)[1]!;
    expect(split).toMatchObject({ id: "g", total: -5000 });
    expect(split.parts).toHaveLength(2);
  });

  it("treats a split with one part left as an ordinary entry", () => {
    const only = txn("2026-10-02", -3000, { groupId: "g" });
    expect(entriesFrom([only])[0]!.id).toBe(only.id);
  });

  it("gives each day the balance held that evening, whatever the filter", () => {
    const balances = (filter: LedgerFilter) =>
      Object.fromEntries(
        ledgerDays(transactions, 50000, envelopes, filter, ZONE).map((d) => [d.day, d.balance]),
      );
    expect(balances(all)).toEqual({ "2026-10-03": 50000, "2026-10-02": 58420, "2026-10-01": -36580 });
    expect(balances({ ...all, query: "costco" })).toEqual({ "2026-10-02": 58420 });
  });

  it("searches merchant, note, envelope and amount", () => {
    expect(names({ query: "cafe" })).toEqual(["Café Luna"]);
    expect(names({ query: "costco kids" })).toEqual(["Costco"]);
    expect(names({ query: "84" })).toEqual(["Café Luna"]);
    expect(names({ query: "$84.2" })).toEqual(["Café Luna"]);
    expect(names({ query: "840" })).toEqual(["Rent"]);
    expect(names({ query: "50" })).toEqual(["Costco"]);
    expect(names({ query: "income" })).toEqual(["Pay"]);
    expect(names({ query: "." })).toEqual([]);
  });

  it("filters by direction and envelope", () => {
    expect(names({ direction: "in" })).toEqual(["Pay"]);
    expect(names({ envelopeId: "kids" })).toEqual(["Costco"]);
  });

  it("counts this month's spending net of refunds, without income", () => {
    const now = Date.parse("2026-10-31T16:00:00Z");
    const list = [
      ...transactions,
      txn("2026-10-04", 1000, { envelopeId: "food" }),
      // Still September in New York.
      txn("2026-10-01T02:00:00Z", -99999, { envelopeId: "food" }),
    ];
    expect(spentThisMonth(list, ZONE, now)).toBe(8420 + 5000 + 84000 - 1000);
  });
});

describe("overview", () => {
  const group = (id: string, ...envelopes: Envelope[]) => ({ id, name: id, envelopes });

  it("splits the total so the slices add up, counting an overspent envelope as empty", () => {
    const slices = moneySplit(
      [group("everyday", envelope("a", 5000, 2000), envelope("b", 1000, 2500))],
      4000,
    );
    expect(slices.map((s) => [s.name, s.amount])).toEqual([
      ["everyday", 3000],
      ["Unallocated", 4000],
    ]);
  });

  it("folds groups past the third together, losing no money", () => {
    const groups = ["a", "b", "c", "d"].map((id) => group(id, envelope(id, 1000, 0)));
    const slices = moneySplit(groups, 0);
    expect(slices.map((s) => s.name)).toEqual(["a", "b", "Other", "Unallocated"]);
    expect(slices.reduce((sum, s) => sum + s.amount, 0)).toBe(4000);
    expect(moneySplit(groups.slice(0, 3), 0)).toHaveLength(4);
  });

  it("points out overspent envelopes, then low ones, but not a paid bill", () => {
    const all = [
      envelope("paid", 10_000, 10_000),
      envelope("low", 10_000, 9_000),
      envelope("over", 1_000, 1_200),
      envelope("worse", 1_000, 3_000),
      envelope("fine", 10_000, 5_000),
    ];
    const found = needsALook(all, cycles(all, [], []));
    expect(found.map((f) => [f.envelope.id, f.level])).toEqual([
      ["worse", "over"],
      ["over", "over"],
      ["low", "low"],
    ]);
  });

  it("adds up spending since payday, net of refunds and without income", () => {
    const pay = paycheck("2026-08-10", { a: 100 });
    const list = [
      txn("2026-08-12", 500, { envelopeId: "a" }),
      txn("2026-08-12", -2000, { envelopeId: "a" }),
      txn("2026-08-11", -4000, { envelopeId: "b" }),
      txn("2026-08-11", 9900),
      pay,
      txn("2026-08-09", -7000, { envelopeId: "a" }),
    ];
    expect(lastPayday(list)).toBe(pay.at);
    expect(lastPayday(list.slice(0, 3))).toBeNull();
    expect(spendingSince(list, pay.at)).toEqual({
      out: 6000,
      refunds: 500,
      byEnvelope: [
        { envelopeId: "b", spent: 4000 },
        { envelopeId: "a", spent: 1500 },
      ],
    });
  });
});

it("asks for the password the server will accept", () => {
  expect(passwordProblem("Short1!")).toMatch(/10 characters/);
  expect(passwordProblem("alllowercase1!")).toMatch(/capital/);
  expect(passwordProblem("NoSymbols123")).toMatch(/symbol/);
  expect(passwordProblem("Good-Enough1")).toBeNull();
});
