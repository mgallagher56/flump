import { etagFor } from "@flump/api-contract";
import { describe, expect, it } from "vite-plus/test";
import type { VerifiedToken } from "../../auth/token-verifier.js";
import type { McpDataAccess } from "../../data-access.js";
import type { InMemoryDataSet } from "../../provider/in-memory.js";
import { shortId, shortIdKey } from "../../short-ids.js";
import { callResult } from "../../testing/call-result.js";
import { connectTestClient, TEST_TOKEN } from "../../testing/client.js";
import { emptyUser } from "../../testing/personas.js";
import { getProfileAndPlanResult } from "./getProfileAndPlan.js";

const PROFILE_UPDATED = "2026-11-02T10:15:30.123Z";
const PLAN_UPDATED = "2026-11-03T08:00:00.456Z";
const LINE_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const LINE_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const ACCOUNT = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

const ANONYMISED: VerifiedToken = {
  ...TEST_TOKEN,
  scopes: ["mcp:read:anonymized"],
  anonymizeInstitutions: true,
};

const data: InMemoryDataSet = {
  ...emptyUser,
  editableDetails: {
    profile: {
      birthYear: 1988,
      employmentType: "employed",
      annualSalary: 42_000.456,
      payFrequency: "fortnightly",
      payBasis: "hourly",
      hourlyRate: 21.534,
      usualHoursAWeek: 37.5,
      loggedHoursAWeek: 32.25,
      payDayAmount: 520.504,
      monthlyTakeHome: null,
      secondIncomeMonthly: 250.004,
      hasRentalIncome: true,
      rentalIncomeMonthly: 900,
      pensionPercent: 5,
      pensionEmployerPercent: 3,
      isSalarySacrifice: true,
      isSalarySacrificeEmployerNi: false,
      taxRegion: "SCOTLAND",
      // A plan code this release does not know is never passed on.
      studentLoanPlans: ["PLAN_4", "PLAN_9"],
      housingStatus: "mortgage",
      monthlyHousingCost: 950,
      hasMortgage: true,
      propertyOwnershipShare: 50,
      monthlyOtherOutgoings: 1100,
      taxPotAccountId: ACCOUNT,
      taxPotPaymentsOnAccount: true,
      breathingRoomTargetMonths: 6,
      goalOrder: [
        { kind: "debt", id: ACCOUNT },
        { kind: "goal", id: LINE_A },
      ],
      updatedAt: PROFILE_UPDATED,
    },
    retirementPlan: {
      retirementAge: 66,
      planToAge: 92,
      targetYearlyGbp: null,
      targetFromBudget: true,
      targetBudgetLines: [
        { budgetEntryId: LINE_A, status: "stops" },
        { budgetEntryId: LINE_B, status: "changes", monthlyAmount: 120.555 },
      ],
      excludedAccountIds: [ACCOUNT],
      statePensionAge: 67,
      statePensionAnnualForecastGbp: 11_502.4,
      statePensionQualifyingYears: 35,
      growthRates: { lower: 0.02, middle: 0.05, higher: 0.08 },
      inflationRate: 0.02,
      spendingSteps: [{ fromAge: 75, yearlyAmount: 18_000.456 }],
      finalSalaryPensions: [
        { fromAge: 65, yearlyAmount: 9000, risesWithPrices: true, paidFromSalary: false },
      ],
      updatedAt: PLAN_UPDATED,
    },
  },
};

const call = async (dataset: InMemoryDataSet, token: VerifiedToken = TEST_TOKEN) => {
  const h = await connectTestClient(dataset, { token });
  try {
    return await callResult(getProfileAndPlanResult, h, "get_profile_and_plan", {});
  } finally {
    await h.close();
  }
};

describe("get_profile_and_plan", () => {
  it("leaves the UK answers and the plan out where the UK rules do not apply", async () => {
    const h = await connectTestClient(data, { ukRules: false });
    const out = await callResult(getProfileAndPlanResult, h, "get_profile_and_plan", {});
    expect(out.result.retirementPlan).toBeNull();
    expect(out.result.profile).toMatchObject({
      version: etagFor(PROFILE_UPDATED),
      birthYear: 1988,
      secondIncomeMonthlyGbp: 250,
      monthlyHousingCostGbp: 950,
      annualSalaryGbp: null,
      payFrequency: "monthly",
      paidTwiceAMonth: false,
      payBasis: "salary",
      hourlyRateGbp: null,
      usualHoursAWeek: null,
      loggedHoursAWeek: null,
      payDayAmountGbp: null,
      pensionPercent: null,
      pensionEmployerPercent: null,
      isSalarySacrifice: null,
      isSalarySacrificeEmployerNi: false,
      taxRegion: null,
      studentLoanPlans: null,
      taxPotAccountId: null,
      taxPotPaymentsOnAccount: false,
      breathingRoomTargetMonths: 6,
    });
    expect(out.missing).toEqual([]);
    expect(out.assumptions).toEqual([
      expect.objectContaining({ field: "profile", value: "outside_uk" }),
    ]);
    await h.close();
  });

  it("hides the tax pot account and the order until what they name is shared", async () => {
    const readWith = async (...dataSets: McpDataAccess["dataSets"]) => {
      const dataAccess = {
        dataSets: ["profile", ...dataSets],
        showPersonalDetails: false,
      } as const;
      const h = await connectTestClient(data, { dataAccess });
      const out = await callResult(getProfileAndPlanResult, h, "get_profile_and_plan", {});
      await h.close();
      const { taxPotAccountId, goalOrder } = out.result.profile ?? {};
      return { pot: taxPotAccountId !== null, order: goalOrder?.length ?? null };
    };
    expect(await readWith()).toEqual({ pot: false, order: null });
    expect(await readWith("accounts", "debt")).toEqual({ pot: true, order: null });
    expect(await readWith("savingsGoals", "debt")).toEqual({ pot: false, order: 2 });
  });

  it("says when pay arrives twice a month", async () => {
    const details = data.editableDetails;
    if (!details?.profile) {
      throw new Error("The data set has a profile");
    }
    const profile = { ...details.profile, payFrequency: "monthly", paidTwiceAMonth: true };
    const out = await call({ ...data, editableDetails: { ...details, profile } });
    expect(out.result.profile).toMatchObject({ payFrequency: "monthly", paidTwiceAMonth: true });
  });

  it("returns the editable values with the versions stage_changes sends back", async () => {
    const out = await call(data);
    const key = shortIdKey(TEST_TOKEN);
    expect(out.result).toEqual({
      profile: {
        version: etagFor(PROFILE_UPDATED),
        birthYear: 1988,
        employmentType: "employed",
        // Pounds to the penny: 42,000.456 rounds to 42,000.46.
        annualSalaryGbp: 42_000.46,
        payFrequency: "fortnightly",
        paidTwiceAMonth: false,
        payBasis: "hourly",
        hourlyRateGbp: 21.53,
        usualHoursAWeek: 37.5,
        loggedHoursAWeek: 32.25,
        payDayAmountGbp: 520.5,
        monthlyTakeHomeGbp: null,
        secondIncomeMonthlyGbp: 250,
        hasRentalIncome: true,
        rentalIncomeMonthlyGbp: 900,
        pensionPercent: 5,
        pensionEmployerPercent: 3,
        isSalarySacrifice: true,
        isSalarySacrificeEmployerNi: false,
        taxRegion: "SCOTLAND",
        studentLoanPlans: ["PLAN_4"],
        housingStatus: "mortgage",
        monthlyHousingCostGbp: 950,
        hasMortgage: true,
        propertyOwnershipShare: 50,
        monthlyOtherOutgoingsGbp: 1100,
        taxPotAccountId: shortId(key, "acc", ACCOUNT),
        taxPotPaymentsOnAccount: true,
        breathingRoomTargetMonths: 6,
        goalOrder: [
          { kind: "debt", id: shortId(key, "acc", ACCOUNT) },
          { kind: "goal", id: shortId(key, "goal", LINE_A) },
        ],
      },
      retirementPlan: {
        version: etagFor(PLAN_UPDATED),
        retirementAge: 66,
        planToAge: 92,
        targetYearlyGbp: null,
        targetFromBudget: true,
        // The ids list_budget_entries and list_accounts give, never the stored ones.
        targetBudgetLines: [
          { budgetEntryId: shortId(key, "bud", LINE_A), status: "stops" },
          {
            budgetEntryId: shortId(key, "bud", LINE_B),
            status: "changes",
            monthlyAmountGbp: 120.56,
          },
        ],
        excludedAccountIds: [shortId(key, "acc", ACCOUNT)],
        statePensionAge: 67,
        statePensionAnnualForecastGbp: 11_502.4,
        statePensionQualifyingYears: 35,
        growthRates: { lower: 0.02, middle: 0.05, higher: 0.08 },
        inflationRate: 0.02,
        spendingSteps: [{ fromAge: 75, yearlyAmountGbp: 18_000.46 }],
        finalSalaryPensions: [
          { fromAge: 65, yearlyAmountGbp: 9000, risesWithPrices: true, paidFromSalary: false },
        ],
      },
    });
    expect(out.provenance).toMatchObject({
      profile: "user_profiles",
      retirementPlan: "retirement_plans",
    });
  });

  it("gives no profile and the default plan with no version before either is saved", async () => {
    const out = await call(emptyUser);
    expect(out.result.profile).toBeNull();
    expect(out.result.retirementPlan).toMatchObject({
      version: null,
      retirementAge: null,
      growthRates: { lower: 0.02, middle: 0.05, higher: 0.08 },
    });
  });

  it("never passes on a housing answer it does not know", async () => {
    const details = data.editableDetails;
    if (!details?.profile) {
      throw new Error("fixture has a profile");
    }
    const out = await call({
      ...data,
      editableDetails: {
        ...details,
        profile: { ...details.profile, housingStatus: "houseboat" },
      },
    });
    expect(out.result.profile?.housingStatus).toBeNull();
  });

  it("answers for a person who has not said which student loan they have", async () => {
    const details = data.editableDetails;
    if (!details?.profile) {
      throw new Error("fixture has a profile");
    }
    const out = await call({
      ...data,
      editableDetails: { ...details, profile: { ...details.profile, studentLoanPlans: null } },
    });
    expect(out.result.profile?.studentLoanPlans).toBeNull();
  });

  it("never sends the profile's mortgage type: nothing reads it, the mortgage account holds it", async () => {
    const out = await call(data);
    expect(Object.keys(out.result.profile ?? {})).not.toContain("mortgageType");
  });

  it("answers an anonymised token the same: figures and choices only, no names", async () => {
    const out = await call(data, ANONYMISED);
    expect(out.result.profile?.annualSalaryGbp).toBe(42_000.46);
    expect(Object.keys(out.result.profile ?? {})).not.toContain("firstName");
  });
});
