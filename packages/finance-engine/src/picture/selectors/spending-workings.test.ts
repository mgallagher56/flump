// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import type { BudgetEntryItem } from "../../ai-context-pack.js";
import type { FigureWorking } from "../../figure-working.js";
import { PortfolioSnapshot } from "../../portfolio.js";
import { figureUnknown, isFigureKnown } from "../figure.js";
import type { Figure } from "../figure.js";
import { selectMonthsOfCover } from "./months-of-cover.js";
import { ESTIMATED_MINIMUMS_NOTE, selectSafeToSpend } from "./safe-to-spend.js";

// The workings behind Breathing room and Safe to spend: which amounts each lists, and which notes
// it carries. Every amount is worked by hand from the rows in the test.

const row = (over: Partial<BudgetEntryItem>): BudgetEntryItem => ({
  id: "r",
  category: "bills",
  name: "Row",
  amount: 0,
  frequency: "monthly",
  isIncome: false,
  isEssential: true,
  ...over,
});
const income = (amount: number, id = "pay") =>
  row({ id, category: "income", name: "Pay", amount, isIncome: true, isEssential: false });
const bills = (amount: number) => row({ id: "bills", amount });
const savings = (amount: number) =>
  row({ id: "save", category: "savings", name: "Regular saving", amount });
const loanRow = (amount: number) =>
  row({ id: "loan-row", category: "debt", name: "Car loan", amount });

type Accounts = NonNullable<ConstructorParameters<typeof PortfolioSnapshot>[0]>;
const saver = (balance: number): Accounts[number] => ({
  id: "sav",
  name: "Saver",
  type: "Saving",
  balance,
});
const loan = (monthlyContribution: number): Accounts[number] => ({
  id: "loan",
  name: "Car loan",
  type: "Loan",
  balance: -5000,
  interestRate: 9,
  monthlyContribution,
});
// No payment saved, so the minimum is an estimate: 2.5% of 1,500 = 37.50, rounded to 38.
const card: Accounts[number] = { id: "cc", name: "Card", type: "Credit Card", balance: -1500 };

const known = <T>(figure: Figure<T>): T => {
  if (!isFigureKnown(figure)) {
    throw new Error("expected a known figure");
  }
  return figure.value;
};
const cover = (
  budget: Array<BudgetEntryItem>,
  accounts: Accounts,
  keptIncomeIds: Array<string> = [],
) =>
  known(
    selectMonthsOfCover(budget, new PortfolioSnapshot(accounts), {
      excludedAccountIds: [],
      keptIncomeIds,
    }),
  ).workings;
const safe = (budget: Array<BudgetEntryItem>, accounts: Accounts = []) =>
  known(
    selectSafeToSpend(
      figureUnknown(["annualSalary"], "not-set"),
      budget,
      new PortfolioSnapshot(accounts),
    ),
  ).working;
const partsOf = (working: FigureWorking) =>
  working.kind === "sum" ? working.parts.map((p) => [p.labelKey, p.sign, p.amount]) : null;

const COUNTED_ONCE = expect.stringMatching(/count once/);
const ROUNDING = expect.stringMatching(/rounded to the penny/);

const notes = (budget: Array<BudgetEntryItem>, accounts: Accounts) =>
  cover(budget, accounts).monthlyEssentials.notes;

describe("the working for essential spending each month", () => {
  it("lists bills, debt minimums and essential savings, leaving out what is nothing", () => {
    const all = cover([bills(1000), savings(100)], [saver(3900), loan(200)]).monthlyEssentials;
    expect(all).toMatchObject({ kind: "sum", total: 1300 });
    expect(partsOf(all)).toEqual([
      ["essentials", "+", 1000],
      ["debt", "+", 200],
      ["essentialSavings", "+", 100],
    ]);
    expect(all.notes).toBeUndefined();
    expect(partsOf(cover([bills(1000)], [saver(3900)]).monthlyEssentials)).toEqual([
      ["essentials", "+", 1000],
    ]);
    expect(partsOf(cover([loanRow(200)], [saver(3900), loan(200)]).monthlyEssentials)).toEqual([
      ["debt", "+", 200],
    ]);
  });

  it("notes a debt payment entered in both places only when it is the account's minimum", () => {
    expect(notes([bills(1000), loanRow(200)], [loan(200)])).toEqual([COUNTED_ONCE]);
    // 250 budgeted against a 200 minimum: the budget's figure is used, so nothing to explain.
    expect(notes([bills(1000), loanRow(250)], [loan(200)])).toBeUndefined();
  });

  it("notes an estimated minimum, and the penny that rounding adds", () => {
    expect(cover([bills(1000)], [card]).monthlyEssentials.notes).toEqual([ESTIMATED_MINIMUMS_NOTE]);
    // 100.004 of bills and 100.004 of debt show as 100.00 each; together 200.008 is 200.01.
    const rounded = cover([bills(100.004)], [loan(100.004)]).monthlyEssentials;
    expect(partsOf(rounded)).toEqual([
      ["essentials", "+", 100],
      ["debt", "+", 100],
      ["rounding", "+", 0.01],
    ]);
    expect(rounded.notes).toEqual([ROUNDING]);
  });
});

describe("the working for months of cover", () => {
  it("lists only accounts with money in them", () => {
    const { liquidCash } = cover(
      [bills(1000)],
      [saver(2000), { id: "cur", name: "Current", type: "Current", balance: 0 }],
    );
    expect(partsOf(liquidCash)).toEqual([["sav", "+", 2000]]);
  });

  it("divides by what is drawn from savings once kept income is taken off", () => {
    // 1,500 of bills less 600 kept = 900 a month; 2,700 / 900 = 3 months.
    const budget = [bills(1500), income(600, "lodger")];
    const { months } = cover(budget, [saver(2700)], ["lodger"]);
    expect(months).toMatchObject({
      kind: "formula",
      total: 3,
      lines: [
        { label: "Money to draw on", amount: "£2,700" },
        { op: "\u00f7", label: "Drawn from savings a month", amount: "£900" },
      ],
      result: { label: "Breathing room", amount: "About 3 months" },
    });
    expect(months.notes).toHaveLength(2);
    expect(months.notes?.[0]).toMatch(/£600.*£1,500/);
    expect(months.kind === "formula" && months.layoutNotes).toEqual([
      expect.stringMatching(/nearest half month/),
      ...(months.notes ?? []),
    ]);
  });

  it("writes no division when there is nothing to draw on", () => {
    const { months } = cover([bills(1500), income(600, "lodger")], [], ["lodger"]);
    expect(months).toMatchObject({
      kind: "formula",
      total: 0,
      lines: undefined,
      result: undefined,
    });
    expect(months.kind === "formula" && months.sentence).toMatch(/no money.*0 months of £900/);
  });

  it("says nothing is drawn when the kept income covers it all", () => {
    const { months } = cover([bills(1500), income(1800, "pension")], [saver(2700)], ["pension"]);
    expect(months).toMatchObject({ kind: "formula", figureLabel: "breathing room" });
    expect(months.kind === "formula" && months.sentence).toMatch(/£1,800.*covers £1,500/);
    expect(months.kind === "formula" && months.lines).toBeUndefined();
    expect(months.notes).toHaveLength(1);
  });
});

describe("the working for safe to spend", () => {
  it("takes bills, debt and savings off money in, leaving out what is nothing", () => {
    // 2,600 - 1,000 - 200 - 300 = 1,100.
    const all = safe([income(2600), bills(1000), savings(300)], [loan(200)]);
    expect(all).toMatchObject({ kind: "sum", total: 1100, notes: undefined });
    expect(partsOf(all)).toEqual([
      ["moneyIn", "+", 2600],
      ["essentials", "-", 1000],
      ["debt", "-", 200],
      ["savings", "-", 300],
    ]);
    expect(partsOf(safe([income(2600), bills(1000)]))).toEqual([
      ["moneyIn", "+", 2600],
      ["essentials", "-", 1000],
    ]);
    expect(partsOf(safe([income(2600), loanRow(200)], [loan(200)]))).toEqual([
      ["moneyIn", "+", 2600],
      ["debt", "-", 200],
    ]);
  });

  it("carries the same notes as essential spending does", () => {
    expect(safe([income(2600), loanRow(200)], [loan(200)]).notes).toEqual([COUNTED_ONCE]);
    expect(safe([income(2600), bills(1000), loanRow(250)], [loan(200)]).notes).toBeUndefined();
    expect(safe([income(2600), bills(1000)], [card]).notes).toEqual([ESTIMATED_MINIMUMS_NOTE]);
  });

  it("is a sum at exactly nothing left, and two amounts once bills are more than money in", () => {
    expect(safe([income(1000), bills(1000)])).toMatchObject({ kind: "sum", total: 0 });
    const short = safe([income(1000), bills(1200)]);
    expect(short).toMatchObject({
      kind: "formula",
      total: 0,
      notes: undefined,
      lines: [
        { label: "Money in", amount: "£1,000" },
        { label: "Essential bills, debt and savings", amount: "£1,200" },
      ],
      result: { amount: "£0" },
      layoutNotes: [expect.stringMatching(/stops at £0/)],
    });
    expect(safe([income(100), loanRow(200)], [loan(200)]).notes).toEqual([COUNTED_ONCE]);
  });

  it("shows pence when whole pounds would hide which amount is larger", () => {
    expect(safe([income(1000.2), bills(1000.4)])).toMatchObject({
      lines: [{ amount: "£1,000.20" }, { amount: "£1,000.40" }],
    });
  });
});
