/**
 * Tests only: the households the Retirement screen's tests read (E12 S21), as the API answers
 * them, each with a saved retirement plan (`GET /retirement-plan`). The home owner, the renter and
 * the pension-only household are the Pension screen's (`pensionTestData.ts`, personas.ts) with the
 * persona's year of birth and the plan the fixture server's `owner`, `renter` and `pension-only`
 * scenarios answer; the self-employed one is the fixture server's `self-employed` household. The
 * clock is the check-in tests' (20 November 2026, tax year 2026/27).
 */
import type { RetirementPlanDto, UserProfileResponse } from "@flump/api-contract";
import { renterHousehold } from "../budget/budgetTestData";
import type { Household } from "../check-in/checkInTestData";
import { ownerPensionHousehold, pensionOnlyHousehold } from "../pension/pensionTestData";

export interface RetirementHousehold extends Household {
  plan: RetirementPlanDto;
}

/** The saved plan's fields that differ between households. */
type PlanFields = Partial<Omit<RetirementPlanDto, "id" | "userId" | "createdAt" | "updatedAt">>;

/**
 * A plan as the API answers it, the person's id in it as the backend sends it. `saved: false` is
 * the default plan a person gets before the first save: no id, no times, and the backend's default
 * rates (`retirement.service.ts`: 2%, 5% and 8% growth, 2% inflation).
 */
export function retirementPlanDto(
  userId: string,
  fields: PlanFields = {},
  { saved = true }: { saved?: boolean } = {},
): RetirementPlanDto {
  const iso = "2026-11-01T09:00:00.000Z";
  return {
    id: saved ? "8d0f1f6e-1b2c-4d3e-9f40-5a6b7c8d9e01" : null,
    userId,
    retirementAge: null,
    planToAge: null,
    target: null,
    housingOverride: null,
    statePensionAge: null,
    statePensionAnnualForecastGbp: null,
    statePensionQualifyingYears: null,
    growthRates: saved
      ? { lower: 0.02, middle: 0.04, higher: 0.06 }
      : { lower: 0.02, middle: 0.05, higher: 0.08 },
    inflationRate: saved ? 0.025 : 0.02,
    cashSavingsNominalRate: null,
    realRentGrowthRate: 0,
    excludedAccountIds: [],
    spendingSteps: [],
    finalSalaryPensions: [],
    createdAt: saved ? iso : null,
    updatedAt: saved ? iso : null,
    ...fields,
  };
}

/** The fixture server's owner plan (`fixtures.ts` `OWNER_RETIREMENT_PLAN`). */
export const OWNER_PLAN: PlanFields = {
  retirementAge: 65,
  planToAge: 90,
  statePensionAge: 67,
  statePensionQualifyingYears: 35,
  target: { kind: "typed", yearlyAmount: 30_000 },
};

/** The fixture server's renter plan: a State Pension forecast, no target. */
const RENTER_PLAN: PlanFields = {
  retirementAge: 68,
  planToAge: 95,
  statePensionAge: 68,
  statePensionAnnualForecastGbp: 11_500,
};

/** The fixture server's pension-only plan: no State Pension details. */
const PENSION_ONLY_PLAN: PlanFields = { retirementAge: 67, planToAge: 92 };

const withPlan = (
  h: Household,
  profile: Partial<UserProfileResponse>,
  fields: PlanFields,
): RetirementHousehold => ({
  ...h,
  profile: { ...h.profile, ...profile },
  plan: retirementPlanDto(h.profile.userId, fields),
});

/** The home owner, born 1982 (44 in 2026): £96,000 in a pension, £10,000 in a Cash ISA. */
export function ownerRetirementHousehold(fields: PlanFields = OWNER_PLAN): RetirementHousehold {
  return withPlan(ownerPensionHousehold(), { birthYear: 1982 }, fields);
}

/** The renter, born 1997 (29 in 2026), with the pension-only household's 5% and 4%. */
export function renterRetirementHousehold(fields: PlanFields = RENTER_PLAN): RetirementHousehold {
  return withPlan(renterHousehold(), { birthYear: 1997 }, fields);
}

/** The pension-only household, born 1997: one £9,000 pot. */
export function pensionOnlyRetirementHousehold(
  fields: PlanFields = PENSION_ONLY_PLAN,
): RetirementHousehold {
  return withPlan(pensionOnlyHousehold(), { birthYear: 1997 }, fields);
}

/** The fixture server's `self-employed`: the renter's accounts, self-employed in England. */
export function selfEmployedRetirementHousehold(
  fields: PlanFields = RENTER_PLAN,
): RetirementHousehold {
  return withPlan(
    renterHousehold([]),
    {
      birthYear: 1997,
      employmentType: "self-employed",
      annualSalary: null,
      taxRegion: "ENGLAND",
      pensionPercent: null,
      pensionEmployerPercent: null,
    },
    fields,
  );
}
