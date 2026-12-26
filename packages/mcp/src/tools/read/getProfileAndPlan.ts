import { etagFor } from "@flump/api-contract";
import { MCP_NOTICE, PAY_BASES, API_PAY_FREQUENCIES } from "@flump/finance-engine";
import { z } from "zod";
import { dataSetOn, GOAL_ORDER_DATA_SETS, notSharedMissing } from "../../data-access.js";
import type { McpDataAccess } from "../../data-access.js";
import { defineFlumpTool } from "../../define-tool.js";
import { shortId, shortIdKey } from "../../short-ids.js";
import type { McpProfileDetails, McpRetirementPlanDetails } from "../../types.js";
import { round2 } from "./common.js";

const TAX_REGIONS = ["ENGLAND", "WALES", "SCOTLAND", "NORTHERN_IRELAND"] as const;
const EMPLOYMENT_TYPES = ["employed", "self-employed", "other"] as const;
const STUDENT_LOAN_PLANS = ["PLAN_1", "PLAN_2", "PLAN_4", "PLAN_5", "POSTGRAD"] as const;
const HOUSING_STATUSES = ["renting", "mortgage", "own_outright", "living_with_family"] as const;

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
      /** How often pay arrives. */
      payFrequency: z.enum(API_PAY_FREQUENCIES),
      /** Pay arrives twice a month, 24 pay days a year; payFrequency is then monthly. */
      paidTwiceAMonth: z.boolean(),
      /**
       * hourly: the salary is worked out from the hourly rate and the hours (x 52 weeks): the
       * hours log average when there is one, otherwise the usual hours.
       */
      payBasis: z.enum(PAY_BASES),
      hourlyRateGbp: z.number().nullable(),
      usualHoursAWeek: z.number().nullable(),
      loggedHoursAWeek: z.number().nullable(),
      /**
       * Pay for one pay day before tax, pension contributions and salary sacrifice are taken off,
       * when the user typed it that way: the salary is this times the pay days a year (monthly 12, or 24 when paidTwiceAMonth, four-weekly 13, fortnightly 26, weekly 52).
       */
      payDayAmountGbp: z.number().nullable(),
      monthlyTakeHomeGbp: z.number().nullable(),
      secondIncomeMonthlyGbp: z.number().nullable(),
      hasRentalIncome: z.boolean(),
      rentalIncomeMonthlyGbp: z.number().nullable(),
      pensionPercent: z.number().nullable(),
      pensionEmployerPercent: z.number().nullable(),
      isSalarySacrifice: z.boolean().nullable(),
      isSalarySacrificeEmployerNi: z.boolean(),
      taxRegion: z.enum(TAX_REGIONS).nullable(),
      /** null when not answered; empty when the user has no student loan. */
      studentLoanPlans: z.array(z.enum(STUDENT_LOAN_PLANS)).nullable(),
      /** null when not answered. */
      housingStatus: z.enum(HOUSING_STATUSES).nullable(),
      monthlyHousingCostGbp: z.number().nullable(),
      hasMortgage: z.boolean(),
      /** The share of a property the person owns, as a percentage (50 is half). */
      propertyOwnershipShare: z.number(),
      monthlyOtherOutgoingsGbp: z.number().nullable(),
      /** The account counted as the tax pot, as its list_accounts id. */
      taxPotAccountId: z.string().nullable(),
      taxPotPaymentsOnAccount: z.boolean(),
      breathingRoomTargetMonths: z.number().nullable(),
      goalOrder: z.array(z.object({ kind: z.enum(["goal", "debt"]), id: z.string() })).nullable(),
    })
    .nullable(),
  /** Null when the user has not shared Retirement and pensions with AI. */
  retirementPlan: z
    .object({
      /** The version stage_changes sends back with a retirement_plan edit; null until one is saved. */
      version: z.string().nullable(),
      retirementAge: z.number().nullable(),
      planToAge: z.number().nullable(),
      targetYearlyGbp: z.number().nullable(),
      targetFromBudget: z.boolean(),
      /** A budget line target's lines (ids from list_budget_entries); null for any other target. */
      targetBudgetLines: z
        .array(
          z.object({
            budgetEntryId: z.string(),
            status: z.enum(["continues", "stops", "changes"]),
            monthlyAmountGbp: z.number().optional(),
          }),
        )
        .nullable(),
      /** The accounts the plan leaves out, as list_accounts ids. */
      excludedAccountIds: z.array(z.string()),
      statePensionAge: z.number().nullable(),
      statePensionAnnualForecastGbp: z.number().nullable(),
      statePensionQualifyingYears: z.number().nullable(),
      /** Decimals: 0.05 is 5% a year. */
      growthRates: bandSchema,
      inflationRate: z.number(),
      spendingSteps: z.array(z.object({ fromAge: z.number(), yearlyAmountGbp: z.number() })),
      finalSalaryPensions: z.array(
        z.object({
          fromAge: z.number(),
          yearlyAmountGbp: z.number(),
          risesWithPrices: z.boolean(),
          paidFromSalary: z.boolean(),
        }),
      ),
    })
    .nullable(),
});

const money = (value: number | null) => (value === null ? null : round2(value));
/** A stored choice the schema knows, else null (never a value it does not list). */
const oneOf = <T extends string>(allowed: ReadonlyArray<T>, value: string | null): T | null =>
  allowed.find((a) => a === value) ?? null;

function profileOut(p: McpProfileDetails, key: string, ctx: { dataAccess?: McpDataAccess }) {
  return {
    version: etagFor(p.updatedAt),
    birthYear: p.birthYear,
    employmentType: oneOf(EMPLOYMENT_TYPES, p.employmentType),
    annualSalaryGbp: money(p.annualSalary),
    payFrequency: oneOf(API_PAY_FREQUENCIES, p.payFrequency) ?? "monthly",
    paidTwiceAMonth: p.paidTwiceAMonth ?? false,
    payBasis: oneOf(PAY_BASES, p.payBasis) ?? "salary",
    hourlyRateGbp: money(p.hourlyRate),
    usualHoursAWeek: p.usualHoursAWeek,
    loggedHoursAWeek: p.loggedHoursAWeek ?? null,
    payDayAmountGbp: money(p.payDayAmount ?? null),
    monthlyTakeHomeGbp: money(p.monthlyTakeHome),
    secondIncomeMonthlyGbp: money(p.secondIncomeMonthly),
    hasRentalIncome: p.hasRentalIncome,
    rentalIncomeMonthlyGbp: money(p.rentalIncomeMonthly),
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
    housingStatus: oneOf(HOUSING_STATUSES, p.housingStatus),
    monthlyHousingCostGbp: money(p.monthlyHousingCost),
    hasMortgage: p.hasMortgage,
    propertyOwnershipShare: p.propertyOwnershipShare,
    monthlyOtherOutgoingsGbp: money(p.monthlyOtherOutgoings),
    taxPotAccountId:
      p.taxPotAccountId && dataSetOn(ctx, "accounts")
        ? shortId(key, "acc", p.taxPotAccountId)
        : null,
    taxPotPaymentsOnAccount: p.taxPotPaymentsOnAccount ?? false,
    breathingRoomTargetMonths: p.breathingRoomTargetMonths ?? null,
    goalOrder: GOAL_ORDER_DATA_SETS.every((set) => dataSetOn(ctx, set))
      ? (p.goalOrder ?? []).map(({ kind, id }) => ({
          kind,
          id: shortId(key, kind === "goal" ? "goal" : "acc", id),
        }))
      : null,
  };
}

/**
 * The profile as sent where the UK rules do not apply: the answers only they read are null (the
 * default where the field takes no null), as the Profile page leaves them out. They stay saved.
 */
function withoutUkAnswers(p: ReturnType<typeof profileOut>): ReturnType<typeof profileOut> {
  return {
    ...p,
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
  };
}

/** Why the UK answers are null, with no question to ask: there is nothing for the user to add. */
const OUTSIDE_UK_ASSUMPTION = {
  field: "profile",
  value: "outside_uk",
  source: "default" as const,
  reason:
    "The user is outside the UK, so the salary, pension, tax region and student loan answers and the retirement plan are left out. Flump works out none of these outside the UK.",
};

const yearlyGbp = <T extends { yearlyAmount: number }>({ yearlyAmount, ...rest }: T) => ({
  ...rest,
  yearlyAmountGbp: round2(yearlyAmount),
});

function planOut(r: McpRetirementPlanDetails, key: string) {
  return {
    version: r.updatedAt === null ? null : etagFor(r.updatedAt),
    retirementAge: r.retirementAge,
    planToAge: r.planToAge,
    targetYearlyGbp: money(r.targetYearlyGbp),
    targetFromBudget: r.targetFromBudget,
    targetBudgetLines:
      r.targetBudgetLines === null
        ? null
        : r.targetBudgetLines.map((line) => ({
            budgetEntryId: shortId(key, "bud", line.budgetEntryId),
            status: line.status,
            ...(line.status === "changes" &&
              line.monthlyAmount !== undefined && { monthlyAmountGbp: round2(line.monthlyAmount) }),
          })),
    excludedAccountIds: r.excludedAccountIds.map((id) => shortId(key, "acc", id)),
    statePensionAge: r.statePensionAge,
    statePensionAnnualForecastGbp: money(r.statePensionAnnualForecastGbp),
    statePensionQualifyingYears: r.statePensionQualifyingYears,
    growthRates: { ...r.growthRates },
    inflationRate: r.inflationRate,
    spendingSteps: (r.spendingSteps ?? []).map(yearlyGbp),
    finalSalaryPensions: (r.finalSalaryPensions ?? []).map(yearlyGbp),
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
    "The financial details saved on the user's profile (year of birth, employment type, salary, take-home pay, other and rental income, pension contributions and method, tax region, student loan plans, where they live and what it costs, whether they have a mortgage, their share of a property, other spending, the account kept as a tax pot, the months of essentials they want covered, the order they gave their goals and debts) and the retirement plan details (ages, target, State Pension, growth, inflation, the accounts it leaves out, spending that changes from an age, final salary pensions), as stage_changes edits them. Each comes with the version a profile_finance or retirement_plan edit sends back. A retirement plan version of null means no plan is saved yet; the whole retirementPlan is null when the user has not shared Retirement and pensions with AI. Rates in the plan are decimals (0.05 is 5% a year). Budget line, account and goal ids are those list_budget_entries, list_accounts and list_savings_goals give. taxPotAccountId is null when none is set or Accounts is not shared. goalOrder is empty when none is set, and null unless both Savings goals and Cards and loans are shared. Names, email and other profile settings are never returned.",
  input: {},
  result,
  // Up to 200 budget lines and 200 left-out accounts, each a short id (the plan's own caps).
  maxTokens: 12_000,
  async handler(_input, ctx) {
    const details = await ctx.dataProvider.getEditableDetails(ctx.token.userId);
    // The plan is the Retirement page's: left out while that set is not shared.
    const planShared = dataSetOn(ctx, "retirement");
    const ukRules = ctx.ukRules ?? true;
    const key = shortIdKey(ctx.token);
    const profile = details.profile === null ? null : profileOut(details.profile, key, ctx);
    if (!ukRules) {
      return {
        result: { profile: profile && withoutUkAnswers(profile), retirementPlan: null },
        provenance: { profile: "user_profiles", retirementPlan: "not_available" },
        assumptions: [OUTSIDE_UK_ASSUMPTION],
        missing: [],
        notice: MCP_NOTICE,
      };
    }
    return {
      result: {
        profile,
        retirementPlan: planShared ? planOut(details.retirementPlan, key) : null,
      },
      provenance: {
        profile: "user_profiles",
        retirementPlan: planShared ? "retirement_plans" : "not_shared",
      },
      missing: planShared ? [] : [notSharedMissing("retirement", "retirementPlan")],
      notice: MCP_NOTICE,
    };
  },
});

/** The `result` schema inside this tool's output envelope, exported for typed test reads. */
export { result as getProfileAndPlanResult };
