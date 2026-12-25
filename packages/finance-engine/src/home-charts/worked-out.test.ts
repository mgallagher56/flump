import { describe, expect, it } from "vite-plus/test";
import { taxRecord } from "../picture/__fixtures__/builders.js";
import { exampleHomeCharts } from "./example.js";
import { chartData, chartProfile, drawn } from "./home-charts.fixtures.js";
import { isChartClosed, selectHomeChart } from "./index.js";
import type { EveryHomeChartRow, HomeChartKind } from "./index.js";

const chart = (type: HomeChartKind, months: number | null = null) => ({
  type,
  source: "",
  leftOut: [],
  months,
});
const select = (type: HomeChartKind, rows: Partial<EveryHomeChartRow> = {}) =>
  selectHomeChart(chart(type), chartData(rows));
const needOf = (type: HomeChartKind, rows: Partial<EveryHomeChartRow> = {}) => {
  const figures = select(type, rows);
  return figures.kind === "empty" ? figures.need : null;
};

type Accounts = NonNullable<EveryHomeChartRow["accounts"]>;
const LOAN: Accounts[number] = {
  id: "loan",
  name: "Loan",
  type: "Loan",
  balance: 1200,
  interestRate: 0,
  monthlyContribution: 100,
};
const HOME: Accounts = [
  { id: "home", name: "Home", type: "Property", balance: 200_000 },
  {
    id: "mortgage",
    name: "Mortgage",
    type: "Mortgage",
    balance: 100_000,
    interestRate: 6,
    termMonths: 18,
  },
];
const RETIREMENT: EveryHomeChartRow["retirement"] = {
  plan: { retirementAge: 60, planToAge: 80, target: { kind: "typed", yearlyAmount: 20_000 } },
  parts: { countSpendingSteps: false, countFinalSalary: false, countLifetimeIsaBonus: false },
};

describe("the split of a month's pay", () => {
  it("adds up to the pay before tax, each part with its share", () => {
    const split = drawn(select("paySplit"), "paySplit");
    // £38,400 a year is £3,200 a month. The 5% pension is £160.
    expect(split.total).toBeCloseTo(3200, 0);
    expect(split.shares.map(({ part }) => part)).toEqual([
      "takeHome",
      "incomeTax",
      "nationalInsurance",
      "pension",
    ]);
    expect(split.shares.at(-1)).toMatchObject({ amount: 160, share: "5%" });
    expect(split.shares.reduce((sum, { amount }) => sum + amount, 0)).toBeCloseTo(split.total, 2);
  });

  it("needs pay before tax: a typed take-home amount cannot be split", () => {
    expect(needOf("paySplit", { profile: { country: "GB" } })).toBe("pay");
    expect(needOf("paySplit", { profile: { country: "GB", monthlyTakeHome: 2000 } })).toBe(
      "salary",
    );
  });
});

const bill = (id: string, amount: number, dueMonths: Array<number>) => ({
  id,
  category: "bills",
  name: id,
  amount,
  frequency: "annual" as const,
  dueMonths,
});

describe("bills by month", () => {
  it("puts each yearly bill in the month it is due, and no monthly cost", () => {
    const { months, total } = drawn(
      select("billMonths", {
        budgetEntries: [
          bill("MOT", 55, [2]),
          bill("Insurance", 600, [2]),
          bill("Licence", 180, [11]),
          { id: "rent", category: "housing", name: "Rent", amount: 900 },
        ],
      }),
      "billMonths",
    );
    expect(months).toHaveLength(12);
    expect(months[0]?.month).toBe("2026-12");
    expect(months.filter(({ amount }) => amount > 0)).toMatchObject([
      { month: "2027-02", amount: 655, bills: [{ name: "Insurance" }, { name: "MOT" }] },
      { month: "2027-11", amount: 180 },
    ]);
    // 55 + 600 + 180 = 835.
    expect(total).toBe(835);
  });

  it.each([undefined, "2027-06"])(
    "counts every bill while a line linked to pay has no figure (from %s)",
    (startMonth) => {
      const pay = {
        id: "pay",
        category: "income",
        name: "Pay",
        amount: 0,
        frequency: "monthly" as const,
        isIncome: true,
        linkKind: "take-home" as const,
        startMonth,
      };
      const { total } = drawn(
        select("billMonths", {
          profile: { country: "GB" },
          budgetEntries: [pay, bill("Insurance", 600, [2]), bill("Licence", 180, [11])],
        }),
        "billMonths",
      );
      // 600 + 180 = 780.
      expect(total).toBe(780);
    },
  );

  it("needs a yearly or one-off bill", () => {
    expect(needOf("billMonths")).toBe("yearlyBills");
  });
});

describe("the debt countdown", () => {
  it("falls by the saved payment to £0 in the month it is paid off", () => {
    const path = drawn(select("debtPath", { accounts: [LOAN] }), "debtPath");
    // £1,200 at 0% and £100 a month is 12 months from December 2026.
    expect(path).toMatchObject({ owed: 1200, monthly: 100, endMonth: "2027-12" });
    expect(path.points).toHaveLength(13);
    expect(path.points.map(({ owed }) => owed).slice(0, 3)).toEqual([1200, 1100, 1000]);
    expect(path.points.at(-1)).toEqual({ month: "2027-12", owed: 0 });
    expect(path.paymentsEstimated).toBe(false);
    expect(path.leavesOutOverdraft).toBe(false);
  });

  it("keeps a long one to a few dozen points that still end on £0", () => {
    const { points } = drawn(
      select("debtPath", { accounts: [{ ...LOAN, balance: 20_000 }] }),
      "debtPath",
    );
    // 200 months, one point every 6, today's and the last.
    expect(points).toHaveLength(35);
    expect(points.at(-1)?.owed).toBe(0);
  });

  it("says when an overdraft is not in it", () => {
    const accounts = [LOAN, { id: "current", name: "Current", type: "Current", balance: -80 }];
    expect(drawn(select("debtPath", { accounts }), "debtPath").leavesOutOverdraft).toBe(true);
  });

  it("gives no date without every rate, or where the payments never clear it", () => {
    expect(needOf("debtPath", { accounts: [] })).toBe("debts");
    const { interestRate: _rate, ...noRate } = LOAN;
    expect(needOf("debtPath", { accounts: [LOAN, { ...noRate, id: "b" }] })).toBe("debtRates");
    expect(needOf("debtPath", { accounts: [{ ...LOAN, balance: 50_000, interestRate: 30 }] })).toBe(
      "debtsNotCleared",
    );
  });
});

describe("the retirement charts", () => {
  const rows = { retirement: RETIREMENT, profile: { ...chartProfile({}), birthYear: 1980 } };

  it("splits a year's income by where it comes from", () => {
    const income = drawn(select("retirementIncome", rows), "retirementIncome");
    expect(income.target).toBe(20_000);
    expect(income.sources.length).toBeGreaterThan(0);
    expect(income.sources.reduce((sum, { amount }) => sum + amount, 0)).toBeCloseTo(
      income.yearly,
      1,
    );
  });

  it("compares with the target in force at that age", () => {
    const plan = {
      ...RETIREMENT.plan,
      statePensionAge: 67,
      statePensionAnnualForecastGbp: 12_000,
      spendingSteps: [
        { fromAge: 65, yearlyAmount: 15_000 },
        { fromAge: 75, yearlyAmount: 12_000 },
      ],
    };
    const parts = { ...RETIREMENT.parts, countSpendingSteps: true };
    const income = drawn(
      select("retirementIncome", { ...rows, retirement: { plan, parts } }),
      "retirementIncome",
    );
    // Every part has started once the State Pension has, at 67: after 65 and before 75.
    expect(income.age).toBe(67);
    expect(income.target).toBe(15_000);
  });

  it("follows the pots a year at a time to the retirement age, lower to higher", () => {
    const path = drawn(select("pensionPath", rows), "pensionPath");
    // 46 in 2026 and retiring at 60: 14 years, and today.
    expect(path.points).toHaveLength(15);
    expect(path.points.at(-1)?.age).toBe(60);
    const last = path.points.at(-1)?.pots;
    expect(last?.lower).toBeLessThan(last?.middle ?? 0);
    expect(last?.middle).toBeLessThan(last?.higher ?? 0);
  });

  it("says what is missing: the plan's facts, the years ahead, or an answer", () => {
    expect(needOf("pensionPath", { retirement: RETIREMENT })).toBe("retirement");
    expect(needOf("retirementIncome", { retirement: RETIREMENT })).toBe("retirement");
    expect(
      needOf("pensionPath", { ...rows, profile: { ...chartProfile({}), birthYear: 1960 } }),
    ).toBe("retired");
    expect(needOf("retirementIncome")).toBe("notRead");
  });
});

describe("your home", () => {
  it("moves from the lender to the person a year at a time, ending with all of it", () => {
    const path = drawn(select("homePath", { accounts: HOME }), "homePath");
    expect(path.points.map(({ month }) => month)).toEqual(["2026-12", "2027-12", "2028-06"]);
    expect(path.points[0]).toMatchObject({ owed: 100_000, yours: 100_000 });
    expect(path.points.at(-1)).toMatchObject({ owed: 0, yours: 200_000 });
    // 100,000 at 0.5% a month over 18 months is a payment of £5,823.17, which owes
    // 5,823.17 × (1 − 1.005^−6) / 0.005 = £34,336 with six payments left.
    expect(path.points[1]?.owed).toBeGreaterThan(34_300);
    expect(path.points[1]?.owed).toBeLessThan(34_370);
    expect(path.isJoint).toBe(false);
  });

  it("says why there is nothing to draw", () => {
    const [home, mortgage] = HOME;
    if (!home || !mortgage) {
      throw new Error("The fixture has a home and a mortgage");
    }
    expect(needOf("homePath", { accounts: [home] })).toBe("mortgage");
    expect(needOf("homePath", { accounts: [home, { ...mortgage, interestRate: null }] })).toBe(
      "mortgage",
    );
    expect(
      needOf("homePath", { accounts: [home, { ...mortgage, repaymentType: "interest-only" }] }),
    ).toBe("interestOnly");
    const flat = { id: "flat", name: "Flat", type: "Property", balance: 90_000 };
    expect(needOf("homePath", { accounts: [home, flat, mortgage] })).toBe("whichHome");
    expect(needOf("homePath", { accounts: [home, { ...mortgage, balance: 210_000 }] })).toBe(
      "noEquity",
    );
  });
});

describe("allowances used", () => {
  const isa = { id: "i", name: "Cash ISA", type: "Saving", balance: 900, monthlyContribution: 100 };

  it("shows those the saved figures can answer, never an unknown one as £0", () => {
    const only = drawn(select("allowances", { accounts: [isa] }), "allowances");
    // £100 a month since 6 April 2026.
    expect(only.allowances).toEqual([{ key: "isa", used: 900, allowance: 20_000 }]);
    const both = drawn(
      select("allowances", {
        accounts: [isa],
        taxRecords: [
          taxRecord({
            id: "r",
            type: "income",
            name: "Interest",
            category: "savings_interest",
            source: "savings",
            amount: 250,
            date: "2026-06-01",
            frequency: "one-off",
          }),
        ],
      }),
      "allowances",
    );
    // A basic rate taxpayer's Personal Savings Allowance is £1,000.
    expect(both.allowances[1]).toEqual({ key: "savingsInterest", used: 250, allowance: 1000 });
    expect(needOf("allowances", { accounts: [] })).toBe("allowances");
  });
});

const invoice = (
  status: "draft" | "issued" | "paid" | "void",
  issueDate: string,
  total: number,
  paidDate: string | null = null,
) => ({ status, issueDate, paidDate, subtotal: total, total });

describe("invoices by month", () => {
  const invoices = [
    invoice("paid", "2026-10-02", 400, "2026-11-20"),
    invoice("paid", "2026-03-01", 70),
    invoice("issued", "2026-11-25", 380),
    invoice("issued", "2026-02-01", 50),
    invoice("draft", "2026-12-01", 999),
    invoice("void", "2026-12-01", 999),
  ];

  it("puts paid ones where they were paid and waiting ones where they were sent", () => {
    const six = drawn(
      selectHomeChart(chart("invoiceMonths", 6), chartData({ invoices })),
      "invoiceMonths",
    );
    expect(six.months).toHaveLength(6);
    expect(six.months.at(-2)).toEqual({ month: "2026-11", paid: 400, waiting: 380 });
    // The £50 sent in February is still waiting, outside the six months.
    expect(six).toMatchObject({ waiting: 430, waitingOutside: 50, paid: 400 });
    const year = drawn(
      selectHomeChart(chart("invoiceMonths", 12), chartData({ invoices })),
      "invoiceMonths",
    );
    expect(year).toMatchObject({ waiting: 430, waitingOutside: 0, paid: 470 });
  });

  it("has nothing to draw without a sent invoice, or when they could not be read", () => {
    expect(needOf("invoiceMonths", { invoices: [] })).toBe("invoices");
    expect(needOf("invoiceMonths", { invoices: null })).toBe("notRead");
  });
});

describe("a chart whose area is closed", () => {
  it("is not worked out, and is not offered", () => {
    const shut = exampleHomeCharts({ closed: ["debtPath", "retirementIncome", "pensionPath"] });
    expect(selectHomeChart(chart("debtPath"), shut)).toMatchObject({ need: "closed" });
    expect(isChartClosed("debtPath", shut)).toBe(true);
    expect(isChartClosed("homePath", shut)).toBe(false);
    expect(isChartClosed("pie", shut)).toBe(false);
  });
});
