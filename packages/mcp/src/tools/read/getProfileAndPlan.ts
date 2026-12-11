import { etagFor } from "@flump/api-contract";
import { MCP_NOTICE } from "@flump/finance-engine";
import { z } from "zod";
import { defineFlumpTool } from "../../define-tool.js";
import type { McpProfileDetails, McpRetirementPlanDetails } from "../../types.js";
import { round2 } from "./common.js";

const TAX_REGIONS = ["ENGLAND", "WALES", "SCOTLAND", "NORTHERN_IRELAND"] as const;
const EMPLOYMENT_TYPES = ["employed", "self-employed", "other"] as const;
const STUDENT_LOAN_PLANS = ["PLAN_1", "PLAN_2", "PLAN_4", "PLAN_5", "POSTGRAD"] as const;

const bandSchema = z.object({ lower: z.number(), middle: z.number(), higher: z.number() });

const result = z.object({
  /** The profile's financial details, or null when the user has no profile yet. */
  profile: z
    .object({
      /** The version stage_changes sends back with a profile_finance edit. */
      version: z.string(),
      birthYear: z.number().nullable(),
      employmentType: z.enum(EMPLOYMENT_TYPES).nullable(),
      annualSalaryGbp: z.number().nullable(),
      monthlyTakeHomeGbp: z.number().nullable(),
      pensionPercent: z.number().nullable(),
      pensionEmployerPercent: z.number().nullable(),
      isSalarySacrifice: z.boolean().nullable(),
      isSalarySacrificeEmployerNi: z.boolean(),
      taxRegion: z.enum(TAX_REGIONS).nullable(),
      /** null when not answered; empty when the user has no student loan. */
      studentLoanPlans: z.array(z.enum(STUDENT_LOAN_PLANS)).nullable(),
      monthlyHousingCostGbp: z.number().nullable(),
    })
    .nullable(),
  retirementPlan: z.object({
    /** The version stage_changes sends back with a retirement_plan edit; null until one is saved. */
    version: z.string().nullable(),
    retirementAge: z.number().nullable(),
    planToAge: z.number().nullable(),
    targetYearlyGbp: z.number().nullable(),
    targetFromBudget: z.boolean(),
    statePensionAge: z.number().nullable(),
    statePensionAnnualForecastGbp: z.number().nullable(),
    statePensionQualifyingYears: z.number().nullable(),
    /** Decimals: 0.05 is 5% a year. */
    growthRates: bandSchema,
    inflationRate: z.number(),
  }),
});

const money = (value: number | null) => (value === null ? null : round2(value));
/** A stored choice the schema knows, else null (never a value it does not list). */
const oneOf = <T extends string>(allowed: ReadonlyArray<T>, value: string | null): T | null =>
  allowed.find((a) => a === value) ?? null;

function profileOut(p: McpProfileDetails) {
  return {
    version: etagFor(p.updatedAt),
    birthYear: p.birthYear,
    employmentType: oneOf(EMPLOYMENT_TYPES, p.employmentType),
    annualSalaryGbp: money(p.annualSalary),
    monthlyTakeHomeGbp: money(p.monthlyTakeHome),
    pensionPercent: p.pensionPercent,
    pensionEmployerPercent: p.pensionEmployerPercent,
    isSalarySacrifice: p.isSalarySacrifice,
    isSalarySacrificeEmployerNi: p.isSalarySacrificeEmployerNi,
    taxRegion: oneOf(TAX_REGIONS, p.taxRegion),
    studentLoanPlans:
      p.studentLoanPlans === null
        ? null
        : p.studentLoanPlans.flatMap((plan) => {
            const known = oneOf(STUDENT_LOAN_PLANS, plan);
            return known ? [known] : [];
          }),
    monthlyHousingCostGbp: money(p.monthlyHousingCost),
  };
}

function planOut(r: McpRetirementPlanDetails) {
  return {
    version: r.updatedAt === null ? null : etagFor(r.updatedAt),
    retirementAge: r.retirementAge,
    planToAge: r.planToAge,
    targetYearlyGbp: money(r.targetYearlyGbp),
    targetFromBudget: r.targetFromBudget,
    statePensionAge: r.statePensionAge,
    statePensionAnnualForecastGbp: money(r.statePensionAnnualForecastGbp),
    statePensionQualifyingYears: r.statePensionQualifyingYears,
    growthRates: { ...r.growthRates },
    inflationRate: r.inflationRate,
  };
}

/**
 * The values stage_changes edits for the two kinds the user has one of (`profile_finance`,
 * `retirement_plan`), each with the version an edit sends back. Figures and choices only: no
 * name, email, picture or preference is read, so an anonymised token gets the same answer.
 */
export const getProfileAndPlan = defineFlumpTool({
  name: "get_profile_and_plan",
  title: "Profile and retirement plan details",
  description:
    "The financial details saved on the user's profile (year of birth, employment type, salary, take-home pay, pension contributions and method, tax region, student loan plans, rent) and the retirement plan details, as stage_changes edits them. Each comes with the version a profile_finance or retirement_plan edit sends back. A retirement plan version of null means no plan is saved yet. Rates in the plan are decimals (0.05 is 5% a year). Names, email and other profile settings are never returned.",
  input: {},
  result,
  maxTokens: 2000,
  async handler(_input, ctx) {
    const details = await ctx.dataProvider.getEditableDetails(ctx.token.userId);
    return {
      result: {
        profile: details.profile === null ? null : profileOut(details.profile),
        retirementPlan: planOut(details.retirementPlan),
      },
      provenance: { profile: "user_profiles", retirementPlan: "retirement_plans" },
      notice: MCP_NOTICE,
    };
  },
});

/** The `result` schema inside this tool's output envelope, exported for typed test reads. */
export { result as getProfileAndPlanResult };
