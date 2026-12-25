import { describe, expect, it } from "vite-plus/test";
import { selectAccountCards, selectHomeExtraCards } from "./index.js";
import type { HomeExtraCardFigures, HomeExtraCardRows } from "./index.js";

const NOW = new Date("2026-12-24T12:00:00Z");

const line = (
  id: string,
  name: string,
  amount: number,
  more: Partial<NonNullable<HomeExtraCardRows["budgetEntries"]>[number]> = {},
) => ({
  id,
  name,
  amount,
  category: "bills",
  frequency: "monthly",
  isIncome: false,
  isEssential: true,
  ...more,
});

const ROWS: HomeExtraCardRows = {
  profile: {
    country: "GB",
    annualSalary: 38_400,
    employmentType: "employed",
    taxRegion: "ENGLAND",
    pensionPercent: 5,
    isSalarySacrifice: false,
  },
  accounts: [
    { id: "saver", name: "Easy access", type: "Saving", balance: 4300 },
    { id: "card", name: "Card", type: "Credit Card", balance: 1850 },
  ],
  accountDetails: [
    { accountId: "saver", year: 2026, month: 10, value: 4000 },
    { accountId: "saver", year: 2026, month: 11, value: 4180 },
  ],
  budgetEntries: [
    line("pay", "Wages", 2500, { isIncome: true, category: "income" }),
    line("rent", "Rent", 1000),
  ],
  taxRecords: [],
  goals: [],
  work: [],
  invoices: [],
  groups: [],
  plans: [],
  business: null,
  retirement: null,
  countsTarget: true,
  opensYearPlan: true,
  now: NOW,
};

const goal = (id: string, label: string, targetAmount: number | null) => ({
  id,
  label,
  targetAmount,
  accountId: "saver",
});

const cardOf = <Key extends HomeExtraCardFigures["key"]>(
  key: Key,
  rows: Partial<HomeExtraCardRows> = {},
) =>
  selectHomeExtraCards([key], { ...ROWS, ...rows }).find(
    (card): card is Extract<HomeExtraCardFigures, { key: Key }> => card.key === key,
  );

describe("selectHomeExtraCards", () => {
  it("shows take-home pay with the part of pay it is, or nothing without pay", () => {
    const worked = cardOf("income");
    // £38,400 is £3,200 a month before tax.
    expect(worked?.salary).toBe(38_400);
    expect(worked?.kept).toBeCloseTo((worked?.monthly ?? 0) / 3200, 2);
    expect(cardOf("income", { profile: { country: "GB" } })).toBeUndefined();
  });

  it("shows what the budget leaves, below zero when more goes out than comes in", () => {
    expect(cardOf("leftOver")).toMatchObject({ goingOut: 1000, saved: 0 });
    const short = cardOf("leftOver", {
      profile: { country: "GB" },
      budgetEntries: [
        line("pay", "Wages", 900, { isIncome: true, category: "income" }),
        line("rent", "Rent", 1000),
      ],
    });
    expect(short).toMatchObject({ income: 900, leftOver: -100 });
    expect(
      cardOf("leftOver", {
        profile: { country: "GB" },
        budgetEntries: [line("rent", "Rent", 1000)],
      }),
    ).toBeUndefined();
  });

  it("names the largest bill in the first month that has one", () => {
    const budgetEntries = [
      ...(ROWS.budgetEntries ?? []),
      line("mot", "MOT", 55, { frequency: "annual", dueMonths: [2] }),
      line("car", "Car insurance", 612, { frequency: "annual", dueMonths: [2] }),
      line("tv", "TV licence", 180, { frequency: "annual", dueMonths: [6] }),
    ];
    const card = cardOf("billsAhead", { budgetEntries });
    expect(card).toMatchObject({
      name: "Car insurance",
      amount: 612,
      month: "2027-02",
      isOneOff: false,
      others: 1,
    });
    expect(card?.months).toHaveLength(12);
    // February: £612 and £55.
    expect(card?.months.find(({ month }) => month === "2027-02")?.amount).toBe(667);
    expect(cardOf("billsAhead")).toBeUndefined();
  });

  it("follows the goal nearest to its amount that is not reached yet", () => {
    expect(
      cardOf("goals", {
        goals: [goal("a", "Holiday", 4000), goal("b", "Car", 8600), goal("c", "House", 43_000)],
      }),
    ).toMatchObject({
      name: "Car",
      saved: 4300,
      target: 8600,
      percent: 50,
      others: [
        { name: "Holiday", percent: 100 },
        { name: "House", percent: 10 },
      ],
    });
    expect(cardOf("goals", { goals: [goal("a", "One day", null)] })).toBeUndefined();
    expect(cardOf("goals", { goals: null })).toBeUndefined();
  });

  it("shows the first date ahead", () => {
    const accounts = [
      {
        id: "card",
        name: "Card",
        type: "Credit Card",
        balance: 900,
        promoZeroPercentUntil: "2027-03-14",
      },
    ];
    expect(cardOf("nextDates", { accounts })).toMatchObject({
      next: { kind: "zeroPercent", date: "2027-03-14" },
      others: [],
    });
    expect(cardOf("nextDates")).toBeUndefined();
  });

  it("sets breathing room against a target only while targets are open", () => {
    const rows = { profile: { ...ROWS.profile, breathingRoomTargetMonths: 6 } };
    const card = cardOf("breathingRoom", rows);
    expect(card?.target).toBe(6);
    expect(card?.covered).toBeGreaterThan(0);
    expect(cardOf("breathingRoom", { ...rows, countsTarget: false })).toMatchObject({
      target: null,
      covered: null,
    });
  });

  it("adds up what is waiting to be paid, not billed and worked this month", () => {
    const work = [
      { date: "2026-12-03", hoursWorked: 7.5, amount: 300, invoiceId: null },
      { date: "2026-11-20", hoursWorked: 4, amount: 160, invoiceId: "i1" },
    ];
    const invoices = [
      { status: "issued" as const, issueDate: "2026-12-01", subtotal: 160, total: 160 },
      { status: "paid" as const, issueDate: "2026-10-01", subtotal: 90, total: 90 },
    ];
    expect(cardOf("workLog", { work, invoices })).toEqual({
      key: "workLog",
      waiting: 160,
      unpaidInvoices: 1,
      notBilled: 300,
      hoursThisMonth: 7.5,
    });
    expect(cardOf("workLog")).toBeUndefined();
    expect(cardOf("workLog", { work: null })).toBeUndefined();
  });

  it("never adds two currencies together", () => {
    const groups = [
      { name: "Settled", currency: "USD", yourBalance: 0 },
      { name: "Lisbon", currency: "EUR", yourBalance: 52 },
      { name: "Flat", currency: "GBP", yourBalance: 12.5 },
      { name: "Porto", currency: "EUR", yourBalance: -10.1 },
    ];
    expect(cardOf("groupExpenses", { groups })).toEqual({
      key: "groupExpenses",
      currency: "EUR",
      owed: 52,
      owes: 10.1,
      groups: [
        { name: "Lisbon", balance: 52 },
        { name: "Porto", balance: -10.1 },
      ],
      leavesOutCurrency: true,
    });
    expect(cardOf("groupExpenses", { groups: groups.slice(0, 1) })).toBeUndefined();
  });

  it("shows the tax allowance only under UK rules and with an ISA being paid into", () => {
    const accounts = [
      {
        id: "isa",
        name: "Cash ISA",
        type: "Saving",
        accountSubtype: "cash_isa",
        balance: 5000,
        monthlyContribution: 100,
      },
    ];
    // 6 April to 24 December: at £100 a month, no more than £900.
    const card = cardOf("allowances", { accounts });
    expect(card).toMatchObject({ allowance: 20_000, taxYear: "2026/27" });
    expect(card?.used).toBeLessThanOrEqual(900);
    expect(card?.used).toBeGreaterThanOrEqual(800);
    expect(cardOf("allowances", { accounts, profile: { country: "IE" } })).toBeUndefined();
    expect(cardOf("allowances")).toBeUndefined();
  });

  it("compares the newest plan with the budget as an average month", () => {
    const profile = { country: "GB" };
    const card = cardOf("savedPlan", {
      profile,
      plans: [
        {
          id: "p2",
          name: "No rent",
          changes: [
            {
              id: "c",
              kind: "stop",
              line: { entryId: "rent" },
              lineName: "Rent",
              fromMonth: "2026-12",
              toMonth: null,
            },
          ],
        },
        { id: "p1", name: "Older", changes: [] },
      ],
    });
    // £2,500 less £1,000 is £1,500 as it is, and £2,500 with no rent.
    expect(card).toMatchObject({ id: "p2", yours: 1500, withPlan: 2500 });
  });

  it("adds up a business's regular costs and what it owes its owner", () => {
    const business = {
      name: "Acme",
      costs: [
        {
          id: "a",
          name: "Hosting",
          amount: 10,
          frequency: "monthly" as const,
          status: "active" as const,
        },
        {
          id: "b",
          name: "Domain",
          amount: 60,
          frequency: "yearly" as const,
          status: "active" as const,
        },
      ],
      payments: [{ amount: 25, paidBy: "owner" as const, repaidOn: null }],
    };
    // £10 a month is £120 a year, and £60 a year: £180, or £15 a month.
    expect(cardOf("business", { business })).toEqual({
      key: "business",
      name: "Acme",
      aYear: 180,
      aMonth: 15,
      costs: 2,
      owedBack: 25,
    });
    expect(cardOf("business", { business: { ...business, costs: [] } })).toBeUndefined();
  });

  it("keeps the order asked for and leaves out a card with nothing to show", () => {
    expect(
      selectHomeExtraCards(
        ["leftOver", "business", "retirementIncome", "taxPot", "income"],
        ROWS,
      ).map(({ key }) => key),
    ).toEqual(["leftOver", "income"]);
  });
});

describe("selectAccountCards", () => {
  it("follows an account by month, ending on today's balance", () => {
    expect(selectAccountCards(["saver", "gone"], ROWS, "2026-12-24")).toEqual([
      {
        key: "account",
        accountId: "saver",
        name: "Easy access",
        balance: 4300,
        owed: false,
        months: [
          { month: "2026-10", value: 4000 },
          { month: "2026-11", value: 4180 },
          { month: "2026-12", value: 4300 },
        ],
        hasHistory: true,
      },
    ]);
  });

  it("knows that a child's account keeps no history", () => {
    const accounts = [
      { id: "jisa", name: "Child", type: "Saving", balance: 900, childMoney: true },
    ];
    expect(selectAccountCards(["jisa"], { ...ROWS, accounts }, "2026-12-24")).toMatchObject([
      { balance: 900, hasHistory: false, months: [] },
    ]);
  });

  it("says that a card is owed", () => {
    expect(selectAccountCards(["card"], ROWS, "2026-12-24")).toMatchObject([
      { balance: 1850, owed: true },
    ]);
  });
});
