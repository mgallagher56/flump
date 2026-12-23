import { describe, expect, it } from "vite-plus/test";
import { selectBudgetPageFromRows } from "../budget-page.js";
import type { RawAccount } from "../portfolio.js";
import type { BudgetRowLike } from "./budget-rows.js";
import { combineHouseholdBudget, householdOwnBudgetLines } from "./household-budget.js";
import type { HouseholdBudgetMember } from "./household-budget.js";

const NOW = new Date("2026-12-15T12:00:00Z");

const row = (id: string, over: BudgetRowLike): BudgetRowLike => ({
  id,
  name: id,
  category: "bills",
  amount: 0,
  frequency: "monthly",
  isIncome: false,
  isEssential: true,
  ownership: "sole",
  sharePercent: null,
  ...over,
});
const account = (id: string, over: Partial<RawAccount>): RawAccount => ({
  id,
  name: id,
  type: "Savings",
  balance: 0,
  ...over,
});
const member = (
  addedBy: "you" | "other",
  budgetEntries: Array<BudgetRowLike>,
  accounts: Array<RawAccount> = [],
): HouseholdBudgetMember => ({
  addedBy,
  lines: householdOwnBudgetLines({ profile: null, accounts, budgetEntries }, NOW, "GBP"),
  accounts,
});

const half = { ownership: "joint", sharePercent: 50 };
/** The worked example of E34-C5-plan.md section 6, signed 22 December 2026 (fable-decider). */
const A = () =>
  member(
    "you",
    [
      row("rent", { category: "housing", amount: 1200, ...half }),
      row("council", { amount: 2160, frequency: "annual", ...half }),
      row("gym", { category: "expenses", amount: 40, isEssential: false }),
      row("card-payment", { category: "debt", amount: 100, isEssential: false }),
    ],
    [
      account("easy-saver", { balance: 9000 }),
      account("card", { type: "Credit Card", balance: -2000, monthlyContribution: 60 }),
    ],
  );
const B = () =>
  member(
    "other",
    [
      row("rent-b", { category: "housing", amount: 1200, ...half }),
      row("groceries", { category: "expenses", amount: 90, frequency: "weekly" }),
      row("regular-saver", { category: "savings", amount: 150 }),
    ],
    [
      account("joint-current", { type: "Current", balance: 4000, ...half }),
      account("loan", { type: "Loan", balance: -5000, monthlyContribution: 120 }),
    ],
  );

const missing = (...m: Parameters<typeof member>) => {
  const budget = combineHouseholdBudget([member(...m)]);
  return [budget.breathingRoom, budget.breathingRoomMissing];
};

const withCarLoan = (over: BudgetRowLike) =>
  combineHouseholdBudget([
    member(
      "you",
      [row("Car loan payment", { amount: 300, ...over })],
      [
        account("Car loan", { type: "Loan", balance: -4000, monthlyContribution: 100 }),
        account("card", { type: "Credit Card", balance: -500, monthlyContribution: null }),
        account("saver", { balance: 1300 }),
      ],
    ),
    member("other", [row("bill", { amount: 100 })]),
  ]).breathingRoom;

describe("combineHouseholdBudget", () => {
  it("gives the signed worked example, line by line", () => {
    const budget = combineHouseholdBudget([A(), B()]);
    // 1200 x 50%; 2160 / 12 x 50%; 40; 100; 1200 x 50%; 90 x 52 / 12; 150.
    expect(budget.lines.map((l) => [l.addedBy, l.line, l.monthly, l.joint])).toEqual([
      ["you", "rent", 600, true],
      ["you", "council", 90, true],
      ["you", "gym", 40, false],
      ["you", "card-payment", 100, false],
      ["other", "rent-b", 600, true],
      ["other", "groceries", 390, false],
      ["other", "regular-saver", 150, false],
    ]);
    expect(budget.totalMonthly).toBe(1970);
    expect(budget.categories).toEqual([
      { category: "housing", monthly: 1200 },
      { category: "expenses", monthly: 430 },
      { category: "savings", monthly: 150 },
      { category: "debt", monthly: 100 },
      { category: "bills", monthly: 90 },
    ]);
    // A: 600 + 90 + max(100, 60) = 790. B: 600 + 390 + max(0, 120) + 150 = 1260. Together 2050.
    // 9000 + 4000 x 50% = 11000. 11000 / 2050 = 5.366, so 5.4.
    expect(budget.breathingRoom).toEqual({
      months: 5.4,
      moneyToDrawOn: 11_000,
      monthlyEssentials: 2050,
      countsJointItems: true,
      usesEstimatedMinimums: false,
    });
    expect(budget.breathingRoomMissing).toBeNull();
  });

  it("adds up to the same totals whichever member is first (G3)", () => {
    const one = combineHouseholdBudget([A(), B()]);
    const two = combineHouseholdBudget([B(), A()]);
    expect(two.totalMonthly).toBe(one.totalMonthly);
    expect(two.categories).toEqual(one.categories);
    expect(two.breathingRoom).toEqual(one.breathingRoom);
  });

  it("adds the rounded lines, so the lines on screen add up to the total", () => {
    // 10 a year is 0.8333, shown as 0.83: three make 2.49, not 2.50.
    const lines = ["a", "b", "c"].map((id) => row(id, { amount: 10, frequency: "annual" }));
    const budget = combineHouseholdBudget([member("you", lines)]);
    expect(budget.totalMonthly).toBe(2.49);
    expect(budget.categories).toEqual([{ category: "bills", monthly: 2.49 }]);
  });

  it("names what is missing instead of a breathing room figure", () => {
    const bill = row("bill", { amount: 100 });
    const savings = account("saver", { balance: 500 });
    expect(missing("you", [])).toEqual([null, "both"]);
    expect(missing("you", [bill])).toEqual([null, "savings"]);
    expect(missing("you", [], [savings])).toEqual([null, "essentials"]);
    // A £0 line, a savings line and an account that does not count are not enough.
    expect(
      missing(
        "you",
        [row("zero", {}), row("save", { category: "savings", amount: 50 })],
        [savings],
      ),
    ).toEqual([null, "essentials"]);
    expect(missing("you", [bill], [account("pot", { type: "Pension", balance: 900 })])).toEqual([
      null,
      "savings",
    ]);
    expect(missing("you", [bill], [{ ...savings, childMoney: true }])).toEqual([null, "savings"]);
  });

  it("lets one member's savings cover the other member's essentials", () => {
    const budget = combineHouseholdBudget([
      member("you", [row("bill", { amount: 200 })]),
      // Overdrawn counts as £0, not as a debt taken off: 500 / 200 = 2.5.
      member(
        "other",
        [],
        [
          account("saver", { balance: 500 }),
          account("current", { type: "Current", balance: -300 }),
        ],
      ),
    ]);
    expect(budget.breathingRoom).toMatchObject({
      months: 2.5,
      moneyToDrawOn: 500,
      countsJointItems: false,
    });
  });

  it("says a joint item counts only when it is in the breathing room figure", () => {
    const saver = account("saver", { balance: 1000 });
    const bill = row("bill", { amount: 100 });
    const joint = (rows: Array<BudgetRowLike>, accounts: Array<RawAccount> = []) =>
      combineHouseholdBudget([member("you", [bill, ...rows], [saver, ...accounts])]).breathingRoom
        ?.countsJointItems;
    const loan = (monthlyContribution: number, over = {}) =>
      account("loan", { type: "Loan", balance: -900, monthlyContribution, ...over });
    // Not essential, so it is in the budget and not in the figure.
    expect(joint([row("trips", { amount: 80, isEssential: false, ...half })])).toBe(false);
    expect(joint([row("water", { amount: 80, ...half })])).toBe(true);
    // A joint debt payment of 60 at 50% is 30: it counts over a 20 minimum, not over a 40 one.
    const payment = row("payment", { category: "debt", amount: 60, isEssential: false, ...half });
    expect(joint([payment], [loan(20)])).toBe(true);
    expect(joint([payment], [loan(40)])).toBe(false);
    // The joint loan's own minimum, when that is what counts.
    expect(joint([], [loan(40, half)])).toBe(true);
  });

  it("says when an estimated minimum payment is what counts", () => {
    const card = account("card", {
      type: "Credit Card",
      balance: -2000,
      monthlyContribution: null,
    });
    const saver = account("saver", { balance: 1500 });
    const bill = row("bill", { amount: 100 });
    // The larger of 25 and 2.5% of 2000 is 50: 1500 / 150 = 10.
    expect(
      combineHouseholdBudget([member("you", [bill], [card, saver])]).breathingRoom,
    ).toMatchObject({ months: 10, monthlyEssentials: 150, usesEstimatedMinimums: true });
    // A 60 budget line is larger, so the estimate is not used: 1500 / 160 = 9.375, so 9.4.
    const paid = row("paid", { category: "debt", amount: 60 });
    expect(
      combineHouseholdBudget([member("you", [bill, paid], [card, saver])]).breathingRoom,
    ).toMatchObject({ months: 9.4, monthlyEssentials: 160, usesEstimatedMinimums: false });
  });

  it("sets a payment that names its debt against that debt alone, in the notes too", () => {
    // The loan counts at 300, over its 100 minimum. The card's estimated 25 still counts beside it,
    // with the other person's 100: 1300 / 425 = 3.06.
    expect(withCarLoan({})).toMatchObject({
      months: 3.1,
      monthlyEssentials: 425,
      usesEstimatedMinimums: true,
      countsJointItems: false,
    });
    // A joint one counts at 150 and is said to be joint, though it is not marked essential.
    expect(withCarLoan({ isEssential: false, ...half })).toMatchObject({
      monthlyEssentials: 275,
      countsJointItems: true,
    });
  });
});

const own = (budgetEntries: Array<BudgetRowLike>, rest = {}) =>
  householdOwnBudgetLines({ profile: null, accounts: [], budgetEntries, ...rest }, NOW, "GBP").map(
    ({ row: _row, ...line }) => line,
  );

describe("householdOwnBudgetLines", () => {
  it("never offers an income line, typed or linked to take-home pay", () => {
    const lines = own(
      [
        row("wages", { category: "income", amount: 2000, isIncome: true }),
        row("pay", { category: "income", isIncome: true, linkKind: "take_home" }),
        row("bill", { amount: 30 }),
      ],
      { profile: { annualSalary: 40_000, employmentType: "paye" } },
    );
    expect(lines.map((l) => l.line)).toEqual(["bill"]);
  });

  it("keys the line that reads the saved rent as housing, added or linked, so a share never moves", () => {
    const profile = { housingStatus: "renting" as const, monthlyHousingCost: 950 };
    expect(own([row("bill", { amount: 30 })], { profile })).toContainEqual({
      line: "housing",
      name: "Rent",
      category: "housing",
      joint: false,
      monthly: 950,
      ended: false,
      keptIn: ["GBP"],
    });
    // Linked by the person, then unlinked again: the same key throughout.
    const linked = own([row("my-rent", { category: "housing", linkKind: "housing" })], { profile });
    expect(linked.map((l) => [l.line, l.monthly])).toEqual([["housing", 950]]);
    expect(own([row("bill", { amount: 30 })], { profile }).map((l) => l.line)).toContain("housing");
    // A rent they typed is a line of its own.
    const typed = own([row("my-rent", { category: "housing", amount: 900 })], { profile });
    expect(typed.map((l) => [l.line, l.monthly])).toEqual([["my-rent", 900]]);
  });

  it("gives no amount to a line that does not count this month or is not set", () => {
    const lines = own([
      row("ended", { amount: 10, endMonth: "2026-11" }),
      row("upcoming", { amount: 20, startMonth: "2027-01" }),
      row("last-month", { amount: 30, endMonth: "2026-12" }),
      row("changed", { amount: 40, amountChanges: [{ month: "2026-12", amount: 45 }] }),
      row("no-account", { category: "savings", linkKind: "savings", linkAccountId: null }),
    ]);
    expect(lines.map((l) => [l.line, l.monthly, l.ended])).toEqual([
      ["ended", null, true],
      ["upcoming", null, false],
      ["last-month", 30, false],
      ["changed", 45, false],
      ["no-account", null, false],
    ]);
  });

  it("gives each line the amount the person's own Budget page shows", () => {
    const mortgage = (over: Partial<RawAccount>) => ({
      profile: { housingStatus: "mortgage" as const },
      accounts: [
        // No payment saved, so Budget works out an estimate.
        account("home-loan", {
          type: "Mortgage",
          balance: -180_000,
          interestRate: 4.5,
          termMonths: 300,
          ...over,
        }),
      ],
    });
    const rent = { housingStatus: "renting" as const, monthlyHousingCost: 1000 };
    const linkedRent = row("my-rent", { category: "housing", linkKind: "housing" });
    const bills = [
      row("bill", { amount: 33.335 }),
      row("weekly", { category: "expenses", amount: 25, frequency: "weekly" }),
      row("shared", { amount: 91, ownership: "joint", sharePercent: 40 }),
    ];
    const cases = [
      { ...mortgage({}), budgetEntries: bills },
      { ...mortgage(half), budgetEntries: bills },
      {
        profile: mortgage({}).profile,
        accounts: [
          ...mortgage(half).accounts,
          account("second", { type: "Mortgage", balance: -20_000, monthlyContribution: 150 }),
        ],
        budgetEntries: bills,
      },
      { profile: rent, accounts: [], budgetEntries: [...bills, linkedRent] },
      { profile: rent, accounts: [], budgetEntries: [...bills, { ...linkedRent, ...half }] },
    ];
    for (const rows of cases) {
      const page = selectBudgetPageFromRows({ ...rows, today: NOW });
      const shown = page.categories.flatMap((c) =>
        c.entries.map(
          ({ entry, figure }) =>
            [
              entry.name,
              figure.kind === "notSet" ? null : Math.round(figure.monthly * 100) / 100,
            ] as const,
        ),
      );
      const lines = householdOwnBudgetLines(rows, NOW, "GBP").map(
        (l) => [l.name, l.monthly] as const,
      );
      expect(lines).toHaveLength(4);
      expect(new Map(lines)).toEqual(new Map(shown));
    }
  });

  it("marks a line read from a joint account as joint, at the person's share once", () => {
    const accounts = [account("holiday", { balance: 1, monthlyContribution: 200, ...half })];
    const lines = own(
      [row("save", { category: "savings", linkKind: "savings", linkAccountId: "holiday" })],
      { accounts },
    );
    expect(lines).toMatchObject([{ line: "save", monthly: 100, joint: true }]);
  });
});
