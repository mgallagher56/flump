import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { VerifiedToken } from "../../auth/token-verifier.js";
import { allDataSets } from "../../data-access.js";
import type { McpDataAccess } from "../../data-access.js";
import type { InMemoryDataSet } from "../../provider/in-memory.js";
import { callResult } from "../../testing/call-result.js";
import { connectTestClient } from "../../testing/client.js";
import type { ToolArguments } from "../../testing/client.js";
import { emptyUser } from "../../testing/personas.js";
import { getTaxAllowancesResult } from "./getTaxAllowances.js";
import { getYearHistoryResult } from "./getYearHistory.js";
import { getYearPlanResult } from "./getYearPlan.js";

const on = (at: string) => vi.useFakeTimers({ now: new Date(at), toFake: ["Date"] });
afterEach(() => void vi.useRealTimers());

const only = (...dataSets: McpDataAccess["dataSets"]) => ({
  dataSets,
  showPersonalDetails: false,
});

const FULL_READ: VerifiedToken = {
  userId: "user_test",
  scopes: ["mcp:read:full"],
  anonymizeInstitutions: false,
  type: "pat",
};

async function yearPlan(
  data: InMemoryDataSet,
  args: ToolArguments = {},
  dataAccess = allDataSets(false),
) {
  const h = await connectTestClient(data, { dataAccess });
  try {
    return await callResult(getYearPlanResult, h, "get_year_plan", args);
  } finally {
    await h.close();
  }
}

async function yearHistory(data: InMemoryDataSet, args: ToolArguments = {}) {
  const h = await connectTestClient(data);
  try {
    return await callResult(getYearHistoryResult, h, "get_year_history", args);
  } finally {
    await h.close();
  }
}

async function taxAllowances(data: InMemoryDataSet, dataAccess = allDataSets(false)) {
  const h = await connectTestClient(data, { dataAccess });
  try {
    return await callResult(getTaxAllowancesResult, h, "get_tax_allowances");
  } finally {
    await h.close();
  }
}

const SAVER = "11111111-aaaa-4aaa-8aaa-000000000001";
const LOAN = "11111111-aaaa-4aaa-8aaa-000000000002";

const entry = (id: string, category: string, amount: number, over = {}) => ({
  id,
  category,
  name: `Name ${id}`,
  amount,
  frequency: "monthly",
  isIncome: false,
  isEssential: true,
  ...over,
});

// A month leaves 2,400 - 950 - 790 - 150 = 510. March also pays the 600 car bill: 90 short.
const HOUSEHOLD: InMemoryDataSet = {
  ...emptyUser,
  budgetEntries: [
    entry("pay", "income", 2400, { isIncome: true }),
    entry("rent", "housing", 950),
    entry("food", "expenses", 790),
    entry("isa", "savings", 150),
    entry("car", "bills", 600, { frequency: "annual", dueMonths: [3] }),
  ],
};

const month = (accountId: string, year: number, monthOfYear: number, value: number) => ({
  accountId,
  year,
  month: monthOfYear,
  value,
});

const income = (id: string, category: string, amount: number) => ({
  id,
  type: "income" as const,
  source: "savings" as const,
  category,
  name: `Name ${id}`,
  amount,
  frequency: "one-off" as const,
  date: "2026-09-01",
  endDate: null,
  notes: null,
});

describe("get_year_plan", () => {
  beforeEach(() => void on("2027-01-15T12:00:00.000Z"));

  it("gives each month, the bill due in it, what covers a short month, and the year", async () => {
    const { result, missing } = await yearPlan({
      ...HOUSEHOLD,
      yearPlanChoices: { startMonth: null, moneyInOut: true },
    });
    expect(missing).toEqual([]);
    expect([result.fromMonth, result.toMonth, result.months.length]).toEqual([
      "2027-01",
      "2027-12",
      12,
    ]);
    expect(result.months[0]).toEqual({
      month: "2027-01",
      timing: "current",
      moneyInGbp: 2400,
      goingOutGbp: 1740,
      savedGbp: 150,
      leftOverGbp: 510,
      billsDue: [],
      short: null,
    });
    expect(result.months[2]).toMatchObject({
      goingOutGbp: 2340,
      leftOverGbp: -90,
      billsDue: [
        {
          budgetEntryId: expect.stringMatching(/^bud_/),
          name: "Bills 1",
          category: "bills",
          kind: "out",
          amountGbp: 600,
        },
      ],
      short: { byGbp: 90, fromEarlierMonthsGbp: 90, notCoveredGbp: null },
    });
    expect(result.shortMonths).toBe(1);
    // 12 x 2,400 = 28,800; 12 x 1,740 + 600 = 21,480; 12 x 150 = 1,800; 28,800 - 23,280 = 5,520
    expect(result.year).toEqual({
      moneyInGbp: 28_800,
      goingOutGbp: 21_480,
      savedGbp: 1800,
      leftOverGbp: 5520,
    });
    // 11 x 150 = 1,650; 11 x 510 - 600 = 5,010
    expect(result.ending).toEqual({
      fromMonth: "2027-02",
      toMonth: "2027-12",
      setAsideGbp: 1650,
      leftOverGbp: 5010,
      shortMonthsNeedGbp: 0,
    });
    // 11,400 / 21,480 = 53.1%; 600 / 21,480 = 2.8%; 9,480 / 21,480 = 44.1%
    expect(result.goingOutByCategory).toEqual([
      { category: "housing", yearGbp: 11_400, sharePct: 53.1 },
      { category: "bills", yearGbp: 600, sharePct: 2.8 },
      { category: "expenses", yearGbp: 9480, sharePct: 44.1 },
    ]);
    expect(JSON.stringify(result)).not.toContain("Name ");
  });

  it("starts at the month the person chose, moves on a year, and spreads the bills", async () => {
    const data = { ...HOUSEHOLD, yearPlanChoices: { startMonth: 4, moneyInOut: false } };
    const now = await yearPlan(data);
    expect([now.result.fromMonth, now.result.months[0]?.timing]).toEqual(["2026-04", "past"]);
    expect(now.result.goingOutByCategory).toBeUndefined();
    const next = await yearPlan(data, {
      yearsAhead: 1,
      bills: "spread",
      responseFormat: "detailed",
    });
    expect(next.result.fromMonth).toBe("2027-04");
    expect(next.result.months.map((m) => m.goingOutGbp)).toEqual(Array(12).fill(1790));
    expect(next.result.lines).toHaveLength(5);
  });

  it("leaves out every figure that rests on a set not shared", async () => {
    const data: InMemoryDataSet = {
      ...HOUSEHOLD,
      accounts: [
        { id: SAVER, name: "Saver", type: "Saving", balance: 40, monthlyContribution: 150 },
      ],
      budgetEntries: [
        ...(HOUSEHOLD.budgetEntries ?? []).filter(({ id }) => id !== "isa"),
        entry("isa", "savings", 0, { linkKind: "savings", linkAccountId: SAVER }),
      ],
    };
    const all = await yearPlan(data);
    expect(all.result.months[2]).toMatchObject({ savedGbp: 150, leftOverGbp: -90 });
    const { result, missing } = await yearPlan(data, {}, only("budget"));
    expect(result.year).toEqual({
      moneyInGbp: 28_800,
      goingOutGbp: 21_480,
      savedGbp: null,
      leftOverGbp: null,
    });
    expect(result.months.map((m) => m.short)).toEqual(Array(12).fill(null));
    expect(result.shortMonths).toBeNull();
    expect(result.ending).toMatchObject({
      setAsideGbp: null,
      leftOverGbp: null,
      shortMonthsNeedGbp: null,
    });
    expect(missing.map((m) => m.why).join(" ")).toContain("Accounts and net worth");
    const noIncome = await yearPlan(
      { ...data, budgetEntries: data.budgetEntries?.filter(({ id }) => id !== "pay") },
      {},
      only("budget"),
    );
    expect(noIncome.result.year.moneyInGbp).toBeNull();
    expect(noIncome.missing.map((m) => m.field)).toContain("monthlyIncome");
  });

  it("says what savings cover only while accounts are shared", async () => {
    const data: InMemoryDataSet = {
      ...emptyUser,
      accounts: [{ id: SAVER, name: "Saver", type: "Saving", balance: 40 }],
      budgetEntries: [
        entry("pay", "income", 100, { isIncome: true }),
        entry("rent", "housing", 130),
      ],
    };
    const covered = { byGbp: 30, fromEarlierMonthsGbp: 0, fromSavingsGbp: 30, notCoveredGbp: 0 };
    const shared = await yearPlan(data);
    expect(shared.result.months.slice(0, 2).map((m) => m.short)).toEqual([
      covered,
      { ...covered, fromSavingsGbp: 10, notCoveredGbp: 20 },
    ]);
    const hidden = await yearPlan(data, {}, only("budget"));
    expect(hidden.result.months[0]?.short).toEqual({
      ...covered,
      fromSavingsGbp: null,
      notCoveredGbp: null,
    });
    expect(hidden.missing.map((m) => m.field)).toEqual([
      "months.short.fromSavingsGbp,months.short.notCoveredGbp",
    ]);
  });

  it("asks for a budget, or for money in, when there is none", async () => {
    const none = await yearPlan(emptyUser);
    expect(none.missing.map((m) => m.field)).toEqual(["months"]);
    expect(none.result.year.goingOutGbp).toBeNull();
    const noIncome = await yearPlan({
      ...emptyUser,
      budgetEntries: [entry("rent", "housing", 950)],
    });
    expect(noIncome.result.year).toMatchObject({
      moneyInGbp: null,
      goingOutGbp: 11_400,
      leftOverGbp: null,
    });
    expect(noIncome.result.shortMonths).toBeNull();
    expect(noIncome.missing).toHaveLength(1);
  });

  it("gives names only with personal details on", async () => {
    const h = await connectTestClient(HOUSEHOLD, {
      dataAccess: allDataSets(true),
      token: FULL_READ,
    });
    const out = await callResult(getYearPlanResult, h, "get_year_plan");
    await h.close();
    expect(out.result.months[2]?.billsDue[0]?.name).toBe("Name car");
  });
});

describe("get_year_history", () => {
  beforeEach(() => void on("2027-01-15T12:00:00.000Z"));

  // 2025 ends at 1,000 - 600 = 400 and 2026 at 2,200 - 400 = 1,800, so 2026 is up 1,400.
  const data: InMemoryDataSet = {
    ...emptyUser,
    accounts: [
      { id: SAVER, name: "Private Saver", type: "Saving", balance: 2200 },
      { id: LOAN, name: "Private Loan", type: "Loan", balance: -400 },
    ],
    accountDetails: [
      month(SAVER, 2025, 12, 1000),
      month(LOAN, 2025, 12, -600),
      month(SAVER, 2026, 11, 2200),
      month(LOAN, 2026, 11, -400),
    ],
  };

  it("gives each year, and what each account did in the latest", async () => {
    const { result } = await yearHistory(data);
    const latest = {
      year: 2026,
      isCurrent: false,
      lastRecordedMonth: "2026-11",
      netWorthGbp: 1800,
      comparedWithMonth: "2025-12",
      changeGbp: 1400,
    };
    expect(result.years).toEqual([
      {
        year: 2025,
        isCurrent: false,
        lastRecordedMonth: "2025-12",
        netWorthGbp: 400,
        comparedWithMonth: null,
        changeGbp: null,
      },
      latest,
    ]);
    expect(result.year).toEqual(latest);
    expect(result.accounts.map(({ id: _id, ...row }) => row)).toEqual([
      {
        label: "Saving Account #1",
        isLiability: false,
        startGbp: 1000,
        endGbp: 2200,
        effectOnNetWorthGbp: 1200,
        carriedForward: false,
        addedLater: false,
      },
      {
        label: "Debt Account #1",
        isLiability: true,
        startGbp: 600,
        endGbp: 400,
        effectOnNetWorthGbp: 200,
        carriedForward: false,
        addedLater: false,
      },
    ]);
  });

  it("counts this month only once its check-in is finished or every account has a figure", async () => {
    const started = {
      ...data,
      accountDetails: [...(data.accountDetails ?? []), month(SAVER, 2027, 1, 2500)],
    };
    expect((await yearHistory(started)).result.year?.year).toBe(2026);
    const finished = await yearHistory({
      ...started,
      checkIns: [{ month: "2027-01", completedAt: "2027-01-14T09:00:00.000Z" }],
    });
    expect(finished.result.year).toMatchObject({ year: 2027, isCurrent: true, changeGbp: 300 });
  });

  it("tells a balance added later from one carried forward", async () => {
    const held = "11111111-aaaa-4aaa-8aaa-000000000003";
    const { result } = await yearHistory(
      {
        ...data,
        accounts: [
          ...(data.accounts ?? []),
          { id: held, name: "Held", type: "Saving", balance: 900, heldBefore: true },
        ],
        accountDetails: [
          month(SAVER, 2025, 6, 800),
          ...(data.accountDetails ?? []),
          month(held, 2026, 11, 900),
        ],
      },
      { year: 2025 },
    );
    expect(result.accounts.filter((row) => row.addedLater)).toMatchObject([
      { label: "Saving Account #2", endGbp: 900, carriedForward: false },
    ]);
  });

  it("picks a year, refuses one with nothing recorded, and asks when there is none", async () => {
    expect((await yearHistory(data, { year: 2025 })).result.year?.year).toBe(2025);
    const h = await connectTestClient(data);
    expect(await h.callText("get_year_history", { year: 2024 })).toContain("NOT_FOUND");
    await h.close();
    const none = await yearHistory(emptyUser);
    expect(none.result).toMatchObject({ years: [], year: null, accounts: [] });
    expect(none.missing.map((m) => m.field)).toEqual(["years"]);
  });
});

describe("get_tax_allowances", () => {
  beforeEach(() => void on("2026-12-26T12:00:00.000Z"));

  const data: InMemoryDataSet & Required<Pick<InMemoryDataSet, "profileFacts">> = {
    ...emptyUser,
    baseline: { ...emptyUser.baseline, annualGrossSalary: 30_000 },
    profileFacts: {
      annualSalary: 30_000,
      employmentType: "employed",
      taxRegion: "ENGLAND",
      studentLoanPlans: [],
      pensionPercent: 0,
      isSalarySacrifice: false,
    },
    accounts: [{ id: SAVER, name: "ISA", type: "ISA", balance: 9000, monthlyContribution: 500 }],
    taxRecords: [income("i", "savings_interest", 600), income("d", "dividend_income", 800)],
  };

  it("gives what the saved figures use of each allowance", async () => {
    const { result, missing } = await taxAllowances(data);
    expect(missing).toEqual([]);
    expect(result).toMatchObject({
      taxYear: "2026/27",
      // 9 x 500 = 4,500
      isa: { allowanceGbp: 20_000, usedGbp: 4500, paidInGbp: 4500, closedThisTaxYear: false },
      // 800 - 500 = 300
      savingsInterest: {
        status: "known",
        allowanceGbp: 1000,
        usedGbp: 600,
        aboveGbp: 0,
        recordedGbp: 600,
      },
      dividends: {
        status: "known",
        allowanceGbp: 500,
        usedGbp: 500,
        aboveGbp: 300,
        recordedGbp: 800,
      },
      capitalGainsExemptGbp: 3000,
    });
  });

  it("keeps income back until Self Assessment and the profile are both shared", async () => {
    for (const [access, sets] of [
      [only("accounts"), 2],
      [only("accounts", "selfAssessment"), 1],
      [only("accounts", "profile"), 1],
    ] as const) {
      const { result, missing } = await taxAllowances(data, access);
      expect(result.isa.usedGbp).toBe(4500);
      expect([result.savingsInterest.status, result.dividends.status]).toEqual([
        "not_known",
        "not_known",
      ]);
      expect(result.savingsInterest.recordedGbp).toBeNull();
      expect(missing).toHaveLength(sets);
    }
  });

  it("never shows an unknown use as nothing used", async () => {
    const noSalary = await taxAllowances({
      ...data,
      profileFacts: { ...data.profileFacts, annualSalary: null },
    });
    expect(noSalary.result.savingsInterest).toMatchObject({ status: "not_known", usedGbp: null });
    expect(noSalary.missing.map((m) => m.field)).toEqual(["savingsInterest", "dividends"]);
    const none = await taxAllowances({ ...data, accounts: [], taxRecords: [] });
    expect(none.result.isa.usedGbp).toBeNull();
    expect(none.result.dividends).toMatchObject({ status: "no_records", usedGbp: null });
    expect(none.missing.map((m) => m.field)).toEqual([
      "isa.usedGbp",
      "savingsInterest",
      "dividends",
    ]);
  });
});
