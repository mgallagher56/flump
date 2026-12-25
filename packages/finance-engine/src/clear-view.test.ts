// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { selectClearViewFromRows } from "./clear-view.js";
import { selectHomeCardsFromRows } from "./home-cards.js";
import type { HomeCardsRows } from "./home-cards.js";
import { budgetEntry, taxRecord } from "./picture/__fixtures__/builders.js";
import type { RawAccount } from "./portfolio.js";

const TODAY = new Date("2026-12-25T12:00:00Z");
const view = (rows: Partial<HomeCardsRows> = {}) =>
  selectClearViewFromRows({ today: TODAY, ...rows });

const account = (
  id: string,
  type: RawAccount["type"],
  balance: number,
  more: Partial<RawAccount> = {},
): RawAccount => ({ id, name: id, type, balance, ...more });

/** The household of the approved mock-up, as saved out of order. */
const ACCOUNTS = [
  account("card", "Credit Card", 1200),
  account("house", "Property", 175_000),
  account("isa", "Investment", 4000),
  account("mortgage", "Mortgage", 155_000),
  account("cash", "Saving", 5000),
  account("loan", "Loan", 4800),
  account("pension", "Pension", 21_000),
];
const BUDGET = [
  budgetEntry("pay", "income", "Pay", 2277, { isIncome: true }),
  budgetEntry("home", "housing", "Mortgage payment", 800, { isEssential: true }),
  budgetEntry("food", "expenses", "Groceries", 300, { isEssential: true }),
  budgetEntry("bills", "bills", "Council tax and energy", 280, { isEssential: true }),
  budgetEntry("fun", "expenses", "Going out", 250),
  budgetEntry("debts", "debt", "Card and loan payments", 190, { isEssential: true }),
  budgetEntry("save", "savings", "Into savings", 150),
];

const amounts = (rows: ReadonlyArray<{ id: string; amount: number | null }>) =>
  rows.map((row) => [row.id, row.amount]);

describe("selectClearViewFromRows", () => {
  it("shows nothing as a figure for a person with nothing saved", () => {
    const empty = { rows: [], total: null };
    expect(view()).toMatchObject({
      netWorth: null,
      month: { kind: "unset" },
      breathingRoomMonths: null,
      own: { ...empty, notCounted: [] },
      owe: { ...empty, notCounted: [] },
      moneyIn: empty,
      moneyOut: empty,
      others: { savings: null, pensions: null, estimatedTax: null },
    });
  });

  it("lists what is owned and owed by kind, and each total is net worth's own", () => {
    const { netWorth, own, owe } = view({
      accounts: ACCOUNTS,
      profile: { netWorthCountsPension: true },
    });
    expect(amounts(own.rows)).toEqual([
      ["cash", 5000],
      ["isa", 4000],
      ["pension", 21_000],
      ["house", 175_000],
    ]);
    // 5,000 + 4,000 + 21,000 + 175,000.
    expect(own.total).toBe(205_000);
    expect(amounts(owe.rows)).toEqual([
      ["mortgage", 155_000],
      ["card", 1200],
      ["loan", 4800],
    ]);
    // 155,000 + 1,200 + 4,800.
    expect(owe.total).toBe(161_000);
    // 205,000 - 161,000.
    expect(netWorth).toBe(44_000);
  });

  it("lists apart what net worth leaves out, so the rows still add up to the total", () => {
    const { netWorth, own, owe } = view({
      accounts: [
        ...ACCOUNTS,
        account("student", "Student Loan", 30_000),
        account("junior", "Saving", 900, { childMoney: true }),
      ],
    });
    expect(amounts(own.notCounted)).toEqual([
      ["pension", 21_000],
      ["junior", 900],
    ]);
    // 5,000 + 4,000 + 175,000: neither the pension nor the child's money.
    expect(own.total).toBe(184_000);
    expect(amounts(owe.notCounted)).toEqual([["student", 30_000]]);
    expect(owe.total).toBe(161_000);
    // 184,000 - 161,000.
    expect(netWorth).toBe(23_000);
  });

  it("lists an overdrawn account by its kind alone while amounts are hidden", () => {
    const accounts = [
      account("cash", "Saving", 5000),
      account("current", "Current", -250),
      account("card", "Credit Card", 1200),
    ];
    const { own, owe } = selectClearViewFromRows(
      { today: TODAY, accounts },
      { amountsHidden: true },
    );
    // Among the everyday accounts, as it is above zero, and nothing on the row says otherwise.
    expect(own.rows.map((row) => [row.id, row.belowZero])).toEqual([
      ["current", false],
      ["cash", false],
    ]);
    expect(owe.rows.map((row) => row.id)).toEqual(["card"]);
  });

  it("puts an overdrawn account under what is owed, as a positive amount", () => {
    const { netWorth, own, owe } = view({
      accounts: [account("cash", "Saving", 1000), account("current", "Current", -250)],
    });
    expect(amounts(own.rows)).toEqual([["cash", 1000]]);
    expect(owe.rows).toEqual([
      { id: "current", name: "current", amount: 250, sharePercent: null, belowZero: true },
    ]);
    expect([own.total, owe.total, netWorth]).toEqual([1000, 250, 750]);
  });

  it("counts a joint account and a joint line at the person's share, and says the share", () => {
    const shared = view({
      accounts: [account("joint", "Current", 1000, { ownership: "joint", sharePercent: 40 })],
      budgetEntries: [
        budgetEntry("pay", "income", "Pay", 2000, { isIncome: true }),
        { ...budgetEntry("rent", "housing", "Rent", 900), ownership: "joint" },
      ],
    });
    // 40% of 1,000.
    expect(shared.own.rows).toMatchObject([{ amount: 400, sharePercent: 40 }]);
    // Half of 900: a joint line with no share saved is halved.
    expect(shared.moneyOut.rows).toMatchObject([{ amount: 450, sharePercent: 50 }]);
    expect(shared.moneyOut.total).toBe(450);
    expect(shared.month).toEqual({ kind: "leftOver", figure: 1550, leavesOut: null });
  });

  it("lists the month's money in and out, savings among it, and what is left over", () => {
    const { moneyIn, moneyOut, month, breathingRoomMonths } = view({
      accounts: ACCOUNTS,
      budgetEntries: [...BUDGET, budgetEntry("gym", "expenses", "Gym", 0)],
    });
    expect(amounts(moneyIn.rows)).toEqual([["pay", 2277]]);
    expect(moneyIn.total).toBe(2277);
    // The £0 suggestion is left out.
    expect(moneyOut.rows.map((row) => row.id)).toEqual(BUDGET.slice(1).map((row) => row.id));
    // 800 + 300 + 280 + 250 + 190 + 150.
    expect(moneyOut.total).toBe(1970);
    // 2,277 - 1,970.
    expect(month).toEqual({ kind: "leftOver", figure: 307, leavesOut: null });
    // Cash and the ISA, 9,000, over the essentials, 800 + 300 + 280 + 190 = 1,570: 5.73, to one place.
    expect(breathingRoomMonths).toBe(5.7);
  });

  it("shows weekly and yearly lines as a month's money", () => {
    const { moneyOut } = view({
      budgetEntries: [
        { ...budgetEntry("food", "expenses", "Food", 60), frequency: "weekly" },
        { ...budgetEntry("car", "bills", "Car insurance", 600), frequency: "annual" },
      ],
    });
    // 60 x 52 / 12 = 260, and 600 / 12 = 50.
    expect(amounts(moneyOut.rows)).toEqual([
      ["food", 260],
      ["car", 50],
    ]);
    expect(moneyOut.total).toBe(310);
  });

  it("says short, with the shortfall as a positive amount", () => {
    const { month } = view({
      budgetEntries: [
        budgetEntry("pay", "income", "Pay", 1000, { isIncome: true }),
        budgetEntry("rent", "housing", "Rent", 1080),
      ],
    });
    expect(month).toEqual({ kind: "short", figure: 80, leavesOut: null });
  });

  it("a linked line that is not set has no amount and leaves the totals unknown, never £0", () => {
    const { moneyIn, moneyOut, month } = view({
      budgetEntries: [
        { ...budgetEntry("pay", "income", "Pay", 0, { isIncome: true }), linkKind: "take_home" },
        budgetEntry("rent", "housing", "Rent", 900),
      ],
    });
    expect(moneyIn.rows).toHaveLength(1);
    expect(moneyIn.rows[0]?.amount).toBeNull();
    expect([moneyIn.total, moneyOut.total]).toEqual([null, null]);
    expect(month).toEqual({ kind: "unset" });
  });

  it("says when a mortgaged home has no value saved", () => {
    const accounts = [account("mortgage", "Mortgage", 155_000)];
    expect(view({ accounts }).homeValueMissing).toBe(true);
    expect(view({ accounts: ACCOUNTS }).homeValueMissing).toBe(false);
  });

  it("the totals of other areas are the ones Home's cards show", () => {
    const rows: HomeCardsRows = {
      today: TODAY,
      accounts: ACCOUNTS,
      profile: {
        country: "GB",
        employmentType: "employed",
        annualSalary: 30_000,
      },
      taxRecords: [
        taxRecord({
          id: "rent",
          type: "income",
          source: "rental",
          category: "rental_income",
          name: "Rent",
          amount: 5000,
          date: "2026-10-01",
          frequency: "one-off",
        }),
      ],
    };
    const cards = selectHomeCardsFromRows(rows);
    const { others } = selectClearViewFromRows(rows);
    // 5,000 cash and 4,000 in the ISA.
    expect(others).toEqual({
      savings: 9000,
      pensions: 21_000,
      estimatedTax: expect.objectContaining({ amount: 800 }),
    });
    // 5,000 of rent less the £1,000 property allowance, at 20%.
    expect(cards.tax.due).toBe(800);
    // Without the salary the estimate is not known, and says what is missing.
    const unknown = view({ ...rows, profile: { country: "GB", employmentType: "employed" } });
    expect(unknown.others.estimatedTax).toMatchObject({ amount: null, missing: ["annualSalary"] });
    // Rates announced and not yet confirmed are named, with no budget saved.
    const later = view({
      ...rows,
      today: new Date("2027-05-10T12:00:00Z"),
      taxRecords: (rows.taxRecords ?? []).map((record) => ({ ...record, date: "2027-05-01" })),
    });
    expect(later.ratesNotice?.kind).toBe("provisional");
    expect(selectClearViewFromRows(rows).ratesNotice).toBeNull();
  });
});
