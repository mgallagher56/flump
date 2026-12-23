import { MCP_NOTICE, profileFactsFromProfile } from "@flump/finance-engine";
import type { BuildContextPackInput } from "@flump/finance-engine";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { VerifiedToken } from "../../auth/token-verifier.js";
import { allDataSets } from "../../data-access.js";
import { callResult } from "../../testing/call-result.js";
import type { ResultEnvelope } from "../../testing/call-result.js";
import { connectTestClient, TEST_TOKEN } from "../../testing/client.js";
import { createFakeProvider } from "../../testing/fake-provider.js";
import { emptyUser } from "../../testing/personas.js";
import type { McpServerContext } from "../../types.js";
import { getRetirementPictureResult, runRetirementPlan } from "./getRetirementPicture.js";

type Env = ResultEnvelope<typeof getRetirementPictureResult>;

const FULL: VerifiedToken = { ...TEST_TOKEN, scopes: ["mcp:read:full"] };

// Age 60 this year, whatever year the test runs in.
const birthYear = new Date().getUTCFullYear() - 60;

const PLAN = {
  retirementAge: 60,
  planToAge: 80,
  target: { kind: "typed" as const, yearlyAmount: 20_000 },
  housingOverride: null,
  statePensionAge: 67,
  statePensionAnnualForecastGbp: 11_000,
  statePensionQualifyingYears: null,
  growthRates: { lower: 0.03, middle: 0.04, higher: 0.06 },
  inflationRate: 0.025,
  cashSavingsNominalRate: 0.02,
  realRentGrowthRate: 0,
  excludedAccountIds: [],
};

const saver: BuildContextPackInput = {
  ...emptyUser,
  birthYear,
  accounts: [{ id: "pen", name: "Work pension", type: "Pension", balance: 100_000 }],
  retirementPlan: PLAN,
};

async function picture(data: BuildContextPackInput) {
  const h = await connectTestClient(data, { token: FULL });
  try {
    return await callResult(getRetirementPictureResult, h, "get_retirement_picture", {});
  } finally {
    await h.close();
  }
}

const expectAsked = (e: Env) => {
  for (const m of e.missing) {
    expect(m.why.length, m.field).toBeGreaterThan(0);
    expect(m.askUser.length, m.field).toBeGreaterThan(0);
  }
};

describe("get_retirement_picture: missing details", () => {
  it("with nothing saved asks for accounts, birth year, retirement age and plan-to age", async () => {
    const e = await picture(emptyUser);
    expect(e.missing.map((m) => m.field)).toEqual([
      "accounts",
      "birthYear",
      "retirementAge",
      "planToAge",
    ]);
    expectAsked(e);
    expect(e.assumptions.find((a) => a.field === "growthRates")?.source).toBe("default");
  });

  it("asks for the State Pension details and the target when the plan runs without them", async () => {
    const e = await picture({
      ...saver,
      retirementPlan: {
        ...PLAN,
        target: null,
        statePensionAge: null,
        statePensionAnnualForecastGbp: null,
      },
    });
    expect(e.missing.map((m) => m.field)).toEqual([
      "statePensionAge",
      "statePensionAmount",
      "targetYearlyGbp",
    ]);
    expectAsked(e);
    expect(e.result.targetYearlyIncomeGbp).toBeNull();
    expect(e.result.statePensionIncluded).toBe(false);
  });
});

describe("get_retirement_picture: the saved plan", () => {
  it("includes the State Pension and says the rates come from the profile", async () => {
    const e = await picture(saver);
    expect(e.missing).toEqual([]);
    expect(e.result.statePensionIncluded).toBe(true);
    expect(e.result.targetYearlyIncomeGbp).toBe(20_000);
    const rates = e.assumptions.find((a) => a.field === "growthRates");
    expect(rates?.source).toBe("user_profile");
    expect(rates?.reason?.length).toBeGreaterThan(0);
    // The saved retirement age (60) is not below the current age (60), so nothing was adjusted.
    // Income tax adds its two assumptions: the year, region and method, and what is untaxed.
    expect(e.assumptions.map((a) => a.field)).toEqual([
      "growthRates",
      "incomeTax",
      "untaxedWithdrawals",
      "pensionAccessAge",
    ]);
    const tax = e.assumptions.find((a) => a.field === "incomeTax");
    expect(tax?.source).toBe("default");
    expect(tax?.reason).toContain(
      "No tax region is saved, so England, Wales and Northern Ireland bands are assumed.",
    );
    expect(e.assumptions.find((a) => a.field === "untaxedWithdrawals")?.reason).toBe(
      "Not taxed in this estimate. Capital gains tax, dividend tax and tax on savings interest are not included.",
    );
    expect(e.result.notes).toHaveLength(2);
    expect(e.result.notes[0]).toBe(MCP_NOTICE);
    expect(e.result.notes[1]).toMatch(/today's prices/);
  });

  it("counts spending that changes with age, and says each income figure is for one year", async () => {
    // No growth over 20 years: £462,000 pays 1.1 times spending of £22,000 then £20,000 from 70.
    const e = await picture({
      ...saver,
      accounts: [{ id: "isa", name: "ISA", type: "ISA", balance: 462_000 }],
      retirementPlan: {
        ...PLAN,
        target: { kind: "typed", yearlyAmount: 22_000 },
        growthRates: { lower: 0.025, middle: 0.025, higher: 0.025 },
        spendingSteps: [{ fromAge: 70, yearlyAmount: 20_000 }],
      },
    });
    expect(e.result.estimatedYearlyIncomeGbp?.middle).toBe(24_200);
    expect(e.result.differenceYearlyGbp?.middle).toBe(2200);
    const spending = e.assumptions.find((a) => a.field === "spendingByAge");
    expect(spending?.value).toBe("£20,000 a year from age 70");
    expect(spending?.reason).toContain(
      "A figure that names no age is for the year at the retirement age",
    );
    // A change that has started by the retirement age replaces the target, and the tool says why.
    const fromStart = await picture({
      ...saver,
      retirementPlan: {
        ...PLAN,
        target: { kind: "typed", yearlyAmount: 22_000 },
        spendingSteps: [{ fromAge: 55, yearlyAmount: 18_000 }],
      },
    });
    expect(fromStart.result.targetYearlyIncomeGbp).toBe(18_000);
    expect(fromStart.assumptions.find((a) => a.field === "spendingByAge")?.reason).toMatch(
      /^The latest/,
    );
  });

  it("counts a Lifetime ISA from 60 and says what it counts", async () => {
    // Signed case C: £400 a month entered, £4,000 a year counted. Without the bonus
    // 20,000 + 40,000 = 60,000 over 25 years is £2,400; with it 70,000 is £2,800.
    const isa = {
      id: "lisa",
      name: "Lifetime ISA",
      type: "Saving",
      accountSubtype: "lifetime_isa",
      balance: 20_000,
      monthlyContribution: 400,
      interestRate: 2,
    };
    const plan = { ...saver.retirementPlan, inflationRate: 0.02 };
    const base = {
      ...saver,
      birthYear: birthYear + 20,
      accounts: [isa],
      retirementPlan: { ...plan, retirementAge: 65, planToAge: 90 },
    };
    const off = await picture(base);
    expect(off.result.lifetimeIsa).toEqual({
      startAge: 65,
      insidePlan: true,
      yearlyIncomeGbp: 2400,
      countedYearlyPaymentGbp: 4000,
      paymentLimitApplied: true,
      bonusCounted: false,
    });
    const on = await picture({ ...base, countLifetimeIsaBonus: true });
    expect(on.result.lifetimeIsa?.yearlyIncomeGbp).toBe(2800);
    const early = await picture({
      ...base,
      retirementPlan: { ...plan, retirementAge: 55, planToAge: 58 },
    });
    expect(early.assumptions.find((a) => a.field === "lifetimeIsa")?.reason).toContain(
      "The plan ends by then, so it includes no income from it.",
    );
    expect((await picture(saver)).result.lifetimeIsa).toBeNull();
  });

  it("counts final salary pensions, and leaves salary payments into one out of the pots", async () => {
    // From the published rates: £10,000 at 65; with £12,000 State Pension at 67, 20% of £9,430 tax.
    const base = {
      ...saver,
      birthYear: birthYear + 5,
      accounts: [{ id: "cash", name: "Cash", type: "Saving", balance: 0 }],
      workplacePension: { annualSalary: 48_000, employeePercent: 5, employerPercent: 3 },
      retirementPlan: {
        ...saver.retirementPlan,
        retirementAge: 65,
        planToAge: 85,
        statePensionAge: 67,
        statePensionAnnualForecastGbp: 12_000,
        inflationRate: 0.02,
        finalSalaryPensions: [
          { fromAge: 65, yearlyAmount: 10_000, risesWithPrices: true, paidFromSalary: true },
        ],
      },
    };
    const e = await picture(base);
    expect(e.result.estimatedYearlyIncomeGbp?.middle).toBe(10_000);
    expect(e.result.incomeFromStatePensionAgeAfterTaxGbp?.middle).toBe(20_114);
    expect(e.result.finalSalaryPensions).toEqual([
      {
        fromAge: 65,
        yearlyAmountGbp: 10_000,
        risesWithPrices: true,
        insidePlan: true,
        countedFromAge: 65,
        firstYearGbp: 10_000,
      },
    ]);
    const said = e.assumptions.find((a) => a.field === "finalSalaryPensions");
    expect(said?.value).toBe("£10,000 a year from age 65");
    expect(said?.reason).toContain("so they build no pot");
    expect((await picture(saver)).result.finalSalaryPensions).toEqual([]);
  });

  it("holds pension money back until the minimum age and says so", async () => {
    // Age 40 this year, so 57 long after April 2028. Retiring at 50 with a pension and nothing else.
    const young = { ...saver, birthYear: birthYear + 20 };
    const plan = { ...saver.retirementPlan, retirementAge: 50, planToAge: 90 };
    const e = await picture({ ...young, retirementPlan: plan });
    expect(e.result.pensionAccessAge).toBe(57);
    expect(e.result.estimatedYearlyIncomeAfterTaxGbp?.middle).toBe(0);
    expect(e.result.incomeFromPensionAccessAgeAfterTaxGbp?.middle).toBeGreaterThan(0);
    // The target is £20,000 a year, so the difference is that income less 20,000.
    expect(e.result.differenceFromPensionAccessAgeAfterTaxGbp?.middle).toBeCloseTo(
      (e.result.incomeFromPensionAccessAgeAfterTaxGbp?.middle ?? 0) - 20_000,
      2,
    );
    const reason = e.assumptions.find((a) => a.field === "pensionAccessAge")?.reason;
    expect(reason).toContain("holds no money from pension accounts until age 57");

    const ended = await picture({
      ...young,
      retirementPlan: { ...plan, planToAge: 56 },
    });
    expect(ended.result.incomeFromPensionAccessAgeAfterTaxGbp).toBeNull();
    expect(ended.assumptions.find((a) => a.field === "pensionAccessAge")?.reason).toContain(
      "ends before age 57, so it includes no income from pension accounts",
    );
  });

  it("uses the current age, and says so, when the saved retirement age has passed", async () => {
    const e = await picture({ ...saver, retirementPlan: { ...PLAN, retirementAge: 55 } });
    // Age 60 now, so a saved retirement age of 55 is raised to 60.
    expect(e.result.retirementAge).toBe(60);
    const adjusted = e.assumptions.find((a) => a.field === "retirementAge");
    expect(adjusted).toMatchObject({ value: 60, source: "derived" });
    expect(adjusted?.reason?.length).toBeGreaterThan(0);
  });
});

/** "YYYY-MM" year and month, `back` months before this month. */
const monthsAgo = (back: number) => {
  const d = new Date();
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - back, 1));
  return { year: t.getUTCFullYear(), month: t.getUTCMonth() + 1 };
};

const closedPotTotals = async (plan: BuildContextPackInput["retirementPlan"]) => {
  const e = await picture({
    ...saver,
    accounts: [{ id: "pen", name: "Work pension", type: "Pension", balance: 1500 }],
    closedAccounts: [
      {
        id: "old",
        name: "Old pension",
        type: "Pension",
        balance: 0,
        closedOn: new Date().toISOString().slice(0, 10),
      },
    ],
    retirementPlan: plan,
    accountDetails: [
      { accountId: "pen", ...monthsAgo(1), value: 1000 },
      { accountId: "old", ...monthsAgo(1), value: 400 },
      { accountId: "pen", ...monthsAgo(0), value: 1500 },
      { accountId: "old", ...monthsAgo(0), value: 0 },
    ],
  });
  return e.result.monthlySeries.map((p) => p.totalCountedGbp);
};

describe("get_retirement_picture: monthly series", () => {
  // A fixed mid-month clock (only Date is faked), so the months below and the tool's own idea of
  // "this month" cannot fall either side of a month boundary.
  beforeEach(() =>
    vi.useFakeTimers({ now: new Date("2026-11-15T12:00:00.000Z"), toFake: ["Date"] }),
  );
  afterEach(() => vi.useRealTimers());

  it("starts with no change, then gives each month's change from the one before", async () => {
    const e = await picture({
      ...saver,
      accounts: [{ id: "pen", name: "Work pension", type: "Pension", balance: 13_000 }],
      accountDetails: [2, 1, 0].map((back, i) => ({
        accountId: "pen",
        ...monthsAgo(back),
        value: 11_000 + 1000 * i,
      })),
    });
    const s = e.result.monthlySeries;
    // Three months recorded: 11,000, 12,000, 13,000. The first has nothing before it.
    expect(s.map((p) => p.totalCountedGbp)).toEqual([11_000, 12_000, 13_000]);
    expect(s.map((p) => p.changeFromPreviousGbp)).toEqual([null, 1000, 1000]);
  });

  it("counts a closed pot in its past months, unless the plan leaves it out", async () => {
    // Last month 1,000 + 400, this month 1,500 + 0.
    expect(await closedPotTotals(saver.retirementPlan)).toEqual([1400, 1500]);
    expect(await closedPotTotals({ ...PLAN, excludedAccountIds: ["old"] })).toEqual([1000, 1500]);
  });

  it("keeps only the latest 12 months", async () => {
    const e = await picture({
      ...saver,
      accounts: [{ id: "pen", name: "Work pension", type: "Pension", balance: 15_000 }],
      accountDetails: Array.from({ length: 15 }, (_, i) => ({
        accountId: "pen",
        ...monthsAgo(14 - i),
        value: 1000 * (i + 1),
      })),
    });
    const s = e.result.monthlySeries;
    // 15 months of 1,000 to 15,000; the last 12 are 4,000 to 15,000.
    expect(s).toHaveLength(12);
    expect(s[0]?.totalCountedGbp).toBe(4000);
    expect(s[11]?.totalCountedGbp).toBe(15_000);
  });
});

const ctxFor = (data: BuildContextPackInput): McpServerContext => ({
  token: FULL,
  dataProvider: createFakeProvider(data),
});

describe("runRetirementPlan: rates when the plan cannot run", () => {
  // No birth year, so the engine cannot run the plan and the tool reports the rates itself.
  const noBirthYear = { ...saver, birthYear: undefined };

  it("reports the saved rates and inflation", async () => {
    const run = await runRetirementPlan(ctxFor(noBirthYear));
    expect(run.figures.currentAge).toBeNull();
    expect(run.figures.assumptions).toEqual({
      growthRates: { lower: 0.03, middle: 0.04, higher: 0.06 },
      inflationRate: 0.025,
      // The plan cannot run, so no tax year or region was used.
      withdrawalMethod: "ufpls",
      taxYear: null,
      taxRegion: null,
      taxRegionAssumed: true,
    });
  });

  it("falls back to the reference band when the saved plan has no rates", async () => {
    const run = await runRetirementPlan(
      ctxFor({ ...noBirthYear, retirementPlan: { ...PLAN, growthRates: null } }),
    );
    // Decision RD4: 2%, 5% and 8% until the user changes them.
    expect(run.figures.assumptions.growthRates).toEqual({
      lower: 0.02,
      middle: 0.05,
      higher: 0.08,
    });
  });
});

describe("income tax refused: a Scottish taxpayer in a year with no Scottish rates", () => {
  const SCOT_NOTICE =
    "Scottish Income Tax rates for 2027/28 are not published yet, so there is no estimate for this year.";
  const scot: BuildContextPackInput = {
    ...saver,
    profileFacts: profileFactsFromProfile({ taxRegion: "SCOTLAND" } as never),
  };
  const ctx: McpServerContext = {
    token: FULL,
    dataProvider: createFakeProvider(scot),
    dataAccess: allDataSets(true),
  };

  it("keeps the before-tax figures, nulls the after-tax ones and passes the notice", async () => {
    // June 2027 is in 2027/28, whose Scottish rates are not published.
    const run = await runRetirementPlan(ctx, new Date("2027-06-01T12:00:00Z"));
    expect(run.figures.estimatedYearlyIncomeGbp).not.toBeNull();
    expect(run.figures.differenceYearlyGbp).not.toBeNull();
    expect(run.figures.estimatedYearlyIncomeAfterTaxGbp).toBeNull();
    expect(run.figures.estimatedIncomeTaxYearlyGbp).toBeNull();
    expect(run.figures.differenceYearlyAfterTaxGbp).toBeNull();
    expect(run.figures.incomeTaxNotice).toBe(SCOT_NOTICE);
    expect(run.figures.assumptions.taxYear).toBe("2027/28");
    expect(run.assumptions.find((a) => a.field === "incomeTax")?.reason).toBe(
      `${SCOT_NOTICE} Income figures are before tax and after-tax figures are null.`,
    );
  });

  it("get_retirement_picture answers, with the notice in its notes", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-06-01T12:00:00Z"));
    try {
      const h = await connectTestClient(scot, { token: FULL });
      try {
        const e = await callResult(getRetirementPictureResult, h, "get_retirement_picture", {});
        expect(e.result.notes).toContain(SCOT_NOTICE);
        expect(e.result.estimatedYearlyIncomeAfterTaxGbp).toBeNull();
        expect(e.result.estimatedYearlyIncomeGbp).not.toBeNull();
      } finally {
        await h.close();
      }
    } finally {
      vi.useRealTimers();
    }
  });
});

const taxOf = async (taxRegion: "SCOTLAND" | "ENGLAND") => {
  const e = await picture({
    ...saver,
    profileFacts: { ...profileFactsFromProfile(null), taxRegion },
  });
  return e.assumptions.find((a) => a.field === "incomeTax");
};

describe("get_retirement_picture: whose tax bands it used", () => {
  it("names the saved region, and does not call it assumed", async () => {
    const scottish = await taxOf("SCOTLAND");
    expect(scottish?.value).toMatch(/^\d{4}\/\d{2} allowances and bands, Scotland$/);
    expect(scottish?.source).toBe("user_profile");
    const english = await taxOf("ENGLAND");
    expect(english?.value).toMatch(/, England, Wales and Northern Ireland$/);
    expect(english?.reason).not.toMatch(/No tax region is saved/);
  });
});
