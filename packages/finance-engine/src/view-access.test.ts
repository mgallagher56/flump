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

const NOTHING: ViewAccessChoice = { parts: [], taxYears: [] };
const figures = (choice: Partial<ViewAccessChoice>, rows: ViewAccessRows = ROWS) =>
  selectViewAccessFigures(rows, { ...NOTHING, ...choice });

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
            type: "income",
            category: "self_employed_income",
            name: "Invoice for Harlow Bakery",
            // 500 a month from April to March.
            amount: 6000,
          },
          {
            group: "self-employed",
            type: "expense",
            category: "office_costs",
            name: "Printer",
            amount: 200,
          },
        ],
        estimate: null,
      },
    ]);
    expect(
      figures({ taxYears: ["2025/26", "2026/27", "2024/25"] }).taxYears.map((y) => y.taxYear),
    ).toEqual(["2026/27", "2025/26"]);
  });

  it("sends a tax estimate only when pay is ticked, because it would say something about it", () => {
    const [year] = figures({ parts: ["pay"], taxYears: ["2026/27"] }).taxYears;
    expect(year?.estimate?.bill).toBeGreaterThan(0);
    // The bill for 2026/27 is due on 31 January after the year ends.
    expect(year?.estimate?.billDue).toBe("2028-01-31");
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
            : (choice.parts as Array<string>).includes(part);
        if (!ticked) {
          expect(figures(choice, rows), part).toEqual(sent);
        }
      }
    });
  });
});
