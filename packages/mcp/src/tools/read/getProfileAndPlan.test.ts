import { etagFor } from "@flump/api-contract";
import { describe, expect, it } from "vite-plus/test";
import type { VerifiedToken } from "../../auth/token-verifier.js";
import type { InMemoryDataSet } from "../../provider/in-memory.js";
import { callResult } from "../../testing/call-result.js";
import { connectTestClient, TEST_TOKEN } from "../../testing/client.js";
import { emptyUser } from "../../testing/personas.js";
import { getProfileAndPlanResult } from "./getProfileAndPlan.js";

const PROFILE_UPDATED = "2026-11-02T10:15:30.123Z";
const PLAN_UPDATED = "2026-11-03T08:00:00.456Z";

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
      monthlyTakeHome: null,
      pensionPercent: 5,
      pensionEmployerPercent: 3,
      isSalarySacrifice: true,
      isSalarySacrificeEmployerNi: false,
      taxRegion: "SCOTLAND",
      // A plan code this release does not know is never passed on.
      studentLoanPlans: ["PLAN_4", "PLAN_9"],
      monthlyHousingCost: 950,
      updatedAt: PROFILE_UPDATED,
    },
    retirementPlan: {
      retirementAge: 66,
      planToAge: 92,
      targetYearlyGbp: null,
      targetFromBudget: true,
      statePensionAge: 67,
      statePensionAnnualForecastGbp: 11_502.4,
      statePensionQualifyingYears: 35,
      growthRates: { lower: 0.02, middle: 0.05, higher: 0.08 },
      inflationRate: 0.02,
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
  it("returns the editable values with the versions stage_changes sends back", async () => {
    const out = await call(data);
    expect(out.result).toEqual({
      profile: {
        version: etagFor(PROFILE_UPDATED),
        birthYear: 1988,
        employmentType: "employed",
        // Pounds to the penny: 42,000.456 rounds to 42,000.46.
        annualSalaryGbp: 42_000.46,
        monthlyTakeHomeGbp: null,
        pensionPercent: 5,
        pensionEmployerPercent: 3,
        isSalarySacrifice: true,
        isSalarySacrificeEmployerNi: false,
        taxRegion: "SCOTLAND",
        studentLoanPlans: ["PLAN_4"],
        monthlyHousingCostGbp: 950,
      },
      retirementPlan: {
        version: etagFor(PLAN_UPDATED),
        retirementAge: 66,
        planToAge: 92,
        targetYearlyGbp: null,
        targetFromBudget: true,
        statePensionAge: 67,
        statePensionAnnualForecastGbp: 11_502.4,
        statePensionQualifyingYears: 35,
        growthRates: { lower: 0.02, middle: 0.05, higher: 0.08 },
        inflationRate: 0.02,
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

  it("answers an anonymised token the same: figures and choices only, no names", async () => {
    const out = await call(data, ANONYMISED);
    expect(out.result.profile?.annualSalaryGbp).toBe(42_000.46);
    expect(Object.keys(out.result.profile ?? {})).not.toContain("firstName");
  });
});
