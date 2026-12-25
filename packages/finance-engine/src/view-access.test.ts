// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { budgetEntry, taxRecord } from "./picture/__fixtures__/builders.js";
import type { RawAccount } from "./portfolio.js";
import { selectViewAccessFigures, VIEW_ACCESS_PARTS, viewAccessTaxYears } from "./view-access.js";
import type { ViewAccessChoice, ViewAccessRows } from "./view-access.js";

const TODAY = new Date("2026-12-25T12:00:00Z");

const account = (
  name: string,
  type: RawAccount["type"],
  balance: number,
  more: Partial<RawAccount> = {},
): RawAccount => ({ id: `id-of-${name}`, name, type, balance, ...more });

/** Employed on £60,000 with a workplace pension, savings, a card, a budget and trading income. */
const ROWS: ViewAccessRows = {
  today: TODAY,
  profile: {
    employmentType: "employed",
    annualSalary: 60_000,
    taxRegion: "ENGLAND",
    pensionPercent: 5,
    pensionEmployerPercent: 3,
    isSalarySacrifice: false,
  },
  accounts: [
    account("Rainy day pot", "Saving", 6000),
    account("Blue card", "Credit Card", 1200),
    account("Work pension", "Pension", 21_000),
  ],
  budgetEntries: [
    budgetEntry("b-pay", "income", "Wages", 3000, { isIncome: true }),
    budgetEntry("b-rent", "housing", "Rent to Alex", 1200, { isEssential: true }),
    budgetEntry("b-fun", "expenses", "Climbing", 300),
    budgetEntry("b-save", "savings", "Into the pot", 100),
  ],
  taxRecords: [
    {
      ...taxRecord({
        id: "t-1",
        type: "income",
        source: "self-employed",
        category: "self_employed_income",
        name: "Invoice for Harlow Bakery",
        amount: 500,
        date: "2026-04-06",
      }),
      notes: "a private note",
    },
    taxRecord({
      id: "t-2",
      type: "expense",
      source: "self-employed",
      category: "office_costs",
      name: "Printer",
      amount: 200,
      frequency: "one-off",
      date: "2026-05-01",
    }),
    taxRecord({
      id: "t-3",
      type: "income",
      source: "self-employed",
      category: "self_employed_income",
      name: "Old client",
      amount: 900,
      frequency: "one-off",
      date: "2025-06-01",
    }),
  ],
};

/** A flat let for 12,000 a year, held at a share. */
const RENT = taxRecord({
  id: "t-rent",
  type: "income",
  source: "rental",
  category: "rental_income",
  name: "Flat rent",
  amount: 12_000,
  frequency: "one-off",
  date: "2026-06-01",
});
const withRent = (sharePercent: number): ViewAccessRows => ({
  ...ROWS,
  accounts: [account("Flat", "Property", 200_000, { isRental: true, sharePercent })],
  taxRecords: [...(ROWS.taxRecords ?? []), RENT],
});

/** A budget with no income line of its own, and a saving line that reads an account. */
const linked = (monthlyContribution: number, balance: number): ViewAccessRows => ({
  ...ROWS,
  accounts: [account("Rainy day pot", "Saving", balance, { monthlyContribution })],
  budgetEntries: [
    budgetEntry("b-rent", "housing", "Rent to Alex", 1200, { isEssential: true }),
    {
      ...budgetEntry("b-save", "savings", "Into the pot", 0),
      linkKind: "savings",
      linkAccountId: "id-of-Rainy day pot",
    },
  ],
});

const NOTHING: ViewAccessChoice = { parts: [], taxYears: [] };
const figures = (choice: Partial<ViewAccessChoice>, rows: ViewAccessRows = ROWS) =>
  selectViewAccessFigures(rows, { ...NOTHING, ...choice });

const one = (
  id: string,
  source: "self-employed" | "rental" | "savings",
  type: "income" | "expense",
  category: string,
  amount: number,
) =>
  taxRecord({
    id,
    type,
    source,
    category,
    name: id,
    amount,
    frequency: "one-off",
    date: "2026-06-01",
  });

const client = (date: string) =>
  taxRecord({
    id: date,
    type: "income",
    source: "self-employed",
    category: "self_employed_income",
    name: "Client",
    amount: 30_000,
    frequency: "one-off",
    date,
  });

/** The same person on another day, with a client in each of two tax years. */
const rowsOn = (today: string): ViewAccessRows => ({
  ...ROWS,
  today: new Date(today),
  taxRecords: [client("2026-06-01"), client("2027-05-01")],
});

describe("selectViewAccessFigures", () => {
  it("sends nothing when nothing is ticked", () => {
    expect(figures({})).toEqual({
      accounts: null,
      budget: null,
      pay: null,
      taxYears: [],
      ratesNotice: null,
    });
  });

  it("sends what is owned and owed, with net worth", () => {
    const { accounts } = figures({ parts: ["accounts"] });
    // 6,000 - 1,200. The pension is left out, as it is until a person counts it.
    expect(accounts?.netWorth).toBe(4800);
    expect(accounts?.countsPensions).toBe(false);
    expect(accounts?.own.rows).toEqual([
      { name: "Rainy day pot", amount: 6000, sharePercent: null, belowZero: false },
    ]);
    expect(accounts?.own.notCounted.map((row) => row.name)).toEqual(["Work pension"]);
    expect(accounts?.owe.total).toBe(1200);
  });

  it("sends the budget", () => {
    const { budget } = figures({ parts: ["budget"] });
    // 3,000 - 1,200 - 300 - 100.
    expect(budget?.month).toMatchObject({ kind: "leftOver", figure: 1400 });
    expect(budget?.moneyIn.total).toBe(3000);
    // 1,200 + 300 + 100.
    expect(budget?.moneyOut.total).toBe(1600);
    expect(budget?.moneyOutHasSavings).toBe(true);
  });

  it("sends breathing room only when the savings behind it are ticked too", () => {
    expect(figures({ parts: ["budget"] }).budget?.breathingRoomMonths).toBeNull();
    // 6,000 of savings over 1,200 of essentials a month.
    const noCard = { ...ROWS, accounts: ROWS.accounts?.filter(({ type }) => type === "Saving") };
    const { budget } = figures({ parts: ["budget", "accounts"] }, noCard);
    expect(budget?.breathingRoomMonths).toBe(5);
  });

  it("sends pay and what goes into pensions", () => {
    const { pay } = figures({ parts: ["pay"] });
    expect(pay?.salary).toBe(60_000);
    const { deductions } = pay ?? {};
    // 60,000 / 12 = 5,000, and 5% of it is 250.
    expect(deductions?.pension).toBe(250);
    expect(
      (pay?.takeHomeMonthly ?? 0) +
        (deductions?.incomeTax ?? 0) +
        (deductions?.nationalInsurance ?? 0) +
        (deductions?.studentLoan ?? 0) +
        250,
    ).toBe(5000);
    // 250 + 3% of 5,000.
    expect(pay?.pensionMonthly).toBe(400);
  });

  it("sends take-home pay typed by the person as it is, with nothing taken off", () => {
    const { pay } = figures(
      { parts: ["pay"] },
      { ...ROWS, profile: { monthlyTakeHome: 2100, taxRegion: "ENGLAND" } },
    );
    expect(pay).toMatchObject({ salary: null, takeHomeMonthly: 2100, deductions: null });
  });

  it("sends nothing it does not know as a figure", () => {
    const empty = figures({ parts: VIEW_ACCESS_PARTS, taxYears: ["2026/27"] }, { today: TODAY });
    expect(empty.accounts?.netWorth).toBeNull();
    expect(empty.budget?.month).toEqual({ kind: "unset" });
    expect(empty.pay).toEqual({
      salary: null,
      takeHomeMonthly: null,
      deductions: null,
      pensionMonthly: null,
    });
    expect(empty.taxYears).toEqual([]);
  });

  it("sends the ticked tax years only, each record at its total for the year", () => {
    const { taxYears } = figures({ taxYears: ["2026/27"] });
    expect(taxYears).toEqual([
      {
        taxYear: "2026/27",
        records: [
          {
            group: "self-employed",
            kind: "income",
            type: "income",
            category: "self_employed_income",
            name: "Invoice for Harlow Bakery",
            // 500 a month from April to March.
            amount: 6000,
          },
          {
            group: "self-employed",
            kind: "cost",
            type: "expense",
            category: "office_costs",
            name: "Printer",
            amount: 200,
          },
        ],
        totals: [
          { group: "self-employed", kind: "income", total: 6000 },
          { group: "self-employed", kind: "cost", total: 200 },
        ],
        estimate: null,
      },
    ]);
    expect(
      figures({ taxYears: ["2025/26", "2026/27", "2024/25"] }).taxYears.map((y) => y.taxYear),
    ).toEqual(["2026/27", "2025/26"]);
  });

  it("adds up each source's income and costs, leaving out what is no cost of the year", () => {
    const [year] = figures(
      { taxYears: ["2026/27"] },
      {
        ...ROWS,
        taxRecords: [
          one("sipp", "savings", "expense", "personal_pension", 80),
          one("carried", "rental", "expense", "finance_costs_brought_forward", 900),
          one("agent", "rental", "expense", "legal_management_fees", 150.25),
          one("boiler", "rental", "expense", "repairs_maintenance", 99.8),
          one("rent", "rental", "income", "rental_income", 12_000),
          one("job a", "self-employed", "income", "self_employed_income", 0.1),
          one("job b", "self-employed", "income", "self_employed_income", 0.2),
        ],
      },
    ).taxYears;
    expect(year?.totals).toEqual([
      // 0.10 + 0.20 is 0.30 to the penny.
      { group: "self-employed", kind: "income", total: 0.3 },
      { group: "rental", kind: "income", total: 12_000 },
      // 150.25 + 99.80. The 900 from earlier years is not a cost of this one.
      { group: "rental", kind: "cost", total: 250.05 },
      { group: "rental", kind: "broughtForward", total: 900 },
      { group: "pension", kind: "pension", total: 80 },
    ]);
  });

  it("sends a tax estimate only when pay is ticked, because it would say something about it", () => {
    const [year] = figures({ parts: ["pay"], taxYears: ["2026/27"] }).taxYears;
    expect(year?.estimate?.bill).toBeGreaterThan(0);
    // The bill for 2026/27 is due on 31 January after the year ends.
    expect(year?.estimate?.billDue).toBe("2028-01-31");
  });

  it("sends no estimate for a year with rent unless the accounts are ticked, whatever the share", () => {
    const choice: ViewAccessChoice = { parts: ["pay"], taxYears: ["2026/27", "2025/26"] };
    const [year, lastYear] = figures(choice, withRent(50)).taxYears;
    expect(year?.records.map((record) => record.name)).toContain("Flat rent");
    expect(year?.estimate).toBeNull();
    // No rent that year, so nothing about a property is in it.
    expect(lastYear?.estimate).not.toBeNull();
    expect(figures(choice, withRent(100))).toEqual(figures(choice, withRent(50)));
    const both = figures({ ...choice, parts: ["pay", "accounts"] }, withRent(50));
    expect(both.taxYears[0]?.estimate?.bill).toBeGreaterThan(0);
  });

  it("shows the budget as the person sees it, with the lines filled in from pay and an account", () => {
    const { budget, accounts, pay } = figures({ parts: ["budget"] }, linked(111, 6000));
    const takeHome = figures({ parts: ["pay"] }).pay?.takeHomeMonthly;
    expect(budget?.moneyIn.rows).toEqual([
      { name: "Take-home pay", amount: takeHome, sharePercent: null, belowZero: false },
    ]);
    // 1,200 + the 111 saved on the account.
    expect(budget?.moneyOut.total).toBe(1311);
    expect([accounts, pay]).toEqual([null, null]);
    // The monthly payment is the budget's; what the account holds is not.
    expect(figures({ parts: ["budget"] }, linked(111, 99_999)).budget).toEqual(budget);
  });

  it("names the rates of a budget by its pay alone, never because there are tax records", () => {
    // Next tax year's rates are not confirmed, so worked-out figures name the ones they use.
    const later = { ...ROWS, today: new Date("2028-12-25T12:00:00Z") };
    const records = [
      taxRecord({
        id: "t-later",
        type: "income",
        source: "self-employed",
        category: "self_employed_income",
        name: "Later client",
        amount: 20_000,
        frequency: "one-off",
        date: "2028-06-01",
      }),
    ];
    const withPay = { ...later, budgetEntries: [budgetEntry("b", "expenses", "Climbing", 300)] };
    expect(figures({ parts: ["budget"] }, withPay).ratesNotice).not.toBeNull();
    expect(
      figures({ parts: ["budget"] }, { ...later, taxRecords: records }).ratesNotice,
    ).toBeNull();
  });

  // The rates for 2027/28 are provisional and those for 2026/27 confirmed, whichever day it is. By
  // May 2027 the pay is worked out at the provisional rates as well.
  it.each([
    ["2026-12-25T12:00:00Z", undefined],
    ["2027-05-02T12:00:00Z", "provisional"],
  ])("names the rates of each tax year's bill, not today's (%s)", (today, forPay) => {
    const { taxYears, ratesNotice } = figures(
      { parts: ["pay"], taxYears: ["2026/27", "2027/28"] },
      rowsOn(today),
    );
    expect(taxYears.map((y) => [y.taxYear, y.estimate?.ratesNotice?.kind])).toEqual([
      ["2027/28", "provisional"],
      ["2026/27", undefined],
    ]);
    expect(taxYears.map((y) => typeof y.estimate?.bill)).toEqual(["number", "number"]);
    expect(ratesNotice?.kind).toBe(forPay);
  });

  it("never works out UK tax for somebody whose country has its own rules", () => {
    const abroad = { ...ROWS, profile: { ...ROWS.profile, country: "IE" } };
    const { pay, taxYears } = figures({ parts: ["pay"], taxYears: ["2026/27"] }, abroad);
    expect(pay).toMatchObject({ salary: 60_000, takeHomeMonthly: null, deductions: null });
    expect(taxYears.map((y) => [y.records.length, y.estimate])).toEqual([[2, null]]);
  });

  it("offers the tax years that have records, newest first", () => {
    expect(viewAccessTaxYears(ROWS)).toEqual(["2026/27", "2025/26"]);
    expect(viewAccessTaxYears({ today: TODAY })).toEqual([]);
  });

  it("never sends an id, a note or a receipt", () => {
    const sent = JSON.stringify(
      figures({ parts: VIEW_ACCESS_PARTS, taxYears: ["2026/27", "2025/26"] }),
    );
    expect(sent).toContain("Harlow Bakery");
    expect(sent).not.toMatch(/id-of-|b-pay|t-1|private note|receipt|persona-user/i);
  });

  /**
   * The promise itself: a viewer cannot learn anything about a part that is not ticked, because
   * what they are sent is the same whatever that part holds. Each change alters one part's rows.
   * This budget is all typed. One Flump fills in from pay or an account shows those lines (above).
   */
  describe("is the same whatever the parts left out hold", () => {
    const changes: Record<string, ViewAccessRows> = {
      accounts: {
        ...ROWS,
        accounts: [account("Secret account", "Saving", 99_999), account("Loan", "Loan", 5000)],
      },
      budget: { ...ROWS, budgetEntries: [budgetEntry("x", "expenses", "Secret line", 777)] },
      pay: { ...ROWS, profile: { ...ROWS.profile, annualSalary: 31_000, pensionPercent: 9 } },
      tax: { ...ROWS, taxRecords: [] },
    };
    const choices: Array<ViewAccessChoice> = [0, 1, 2, 3, 4, 5, 6, 7].flatMap((bits) => {
      const parts = VIEW_ACCESS_PARTS.filter((_, at) => bits & (1 << at));
      return [
        { parts, taxYears: [] },
        { parts, taxYears: ["2026/27"] },
      ];
    });

    it.each(choices)("$parts with tax years $taxYears", (choice) => {
      const sent = figures(choice);
      for (const [part, rows] of Object.entries(changes)) {
        const ticked =
          part === "tax"
            ? choice.taxYears.length > 0
            : choice.parts.some((chosen) => chosen === part);
        if (!ticked) {
          expect(figures(choice, rows), part).toEqual(sent);
        }
      }
    });
  });
});
