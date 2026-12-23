import { z } from "zod";
import { IsoDateTime, Money, MoneyNonNegative, ResponseMoney, Uuid } from "../primitives.js";

export const RetirementGrowthRatesSchema = z.strictObject({
  lower: z.number().finite().min(0).max(1),
  middle: z.number().finite().min(0).max(1),
  higher: z.number().finite().min(0).max(1),
});
export type RetirementGrowthRates = z.infer<typeof RetirementGrowthRatesSchema>;

export const RetirementBudgetLineStatusSchema = z.union([
  z.literal("continues"),
  z.literal("stops"),
  z.strictObject({
    kind: z.literal("changes"),
    monthlyAmount: Money,
  }),
]);
export type RetirementBudgetLineStatusDto = z.infer<typeof RetirementBudgetLineStatusSchema>;

export const RetirementBudgetLineSettingSchema = z.strictObject({
  budgetEntryId: Uuid,
  status: RetirementBudgetLineStatusSchema,
});
export type RetirementBudgetLineSettingDto = z.infer<typeof RetirementBudgetLineSettingSchema>;

export const RetirementTargetSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("typed"),
    yearlyAmount: Money,
  }),
  z.strictObject({
    kind: z.literal("budget"),
    lineSettings: z.array(RetirementBudgetLineSettingSchema).max(200),
  }),
]);
export type RetirementTargetDto = z.infer<typeof RetirementTargetSchema>;

export const RetirementHousingOverrideSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("own-outright") }),
  z.strictObject({ kind: z.literal("mortgage-ends-before-retirement") }),
  z.strictObject({
    kind: z.literal("rent-for-life"),
    monthlyRentGbp: Money,
    realRentGrowthRate: z.number().finite().min(-0.2).max(0.5).optional(),
  }),
  z.strictObject({
    kind: z.literal("custom"),
    monthlyAmountGbp: Money,
  }),
  z.strictObject({
    kind: z.literal("mortgage-continues"),
    monthlyPaymentGbp: Money,
    remainingYearsInRetirement: z.number().finite().min(0).max(60),
  }),
]);
export type RetirementHousingOverrideDto = z.infer<typeof RetirementHousingOverrideSchema>;

/** "£20,000 a year from 75": spending after tax, in today's prices, from an age on. */
export const RetirementSpendingStepSchema = z.strictObject({
  fromAge: z.number().int().min(19).max(119),
  yearlyAmount: Money.positive(),
});
export type RetirementSpendingStepDto = z.infer<typeof RetirementSpendingStepSchema>;

/** The most spending changes a plan holds (the engine's `RETIREMENT_SPENDING_STEPS_MAX`). */
export const MAX_RETIREMENT_SPENDING_STEPS = 3;

/**
 * A final salary, career average or other defined benefit pension: the yearly amount before tax,
 * in today's prices, and the age the scheme pays it from. No name, scheme or employer is kept.
 */
export const RetirementFinalSalaryPensionSchema = z.strictObject({
  fromAge: z.number().int().min(50).max(75),
  yearlyAmount: Money.positive(),
  risesWithPrices: z.boolean(),
  /** The saved salary percentages pay for this one. True for one pension at most. */
  paidFromSalary: z.boolean(),
});
export type RetirementFinalSalaryPensionDto = z.infer<typeof RetirementFinalSalaryPensionSchema>;

/** The most of these a plan holds (the engine's `RETIREMENT_FINAL_SALARY_MAX`). */
export const MAX_RETIREMENT_FINAL_SALARY_PENSIONS = 3;

const RetirementPlanFields = z.strictObject({
  retirementAge: z.number().int().min(18).max(110).nullable().optional(),
  planToAge: z.number().int().min(19).max(120).nullable().optional(),
  target: RetirementTargetSchema.nullable().optional(),
  housingOverride: RetirementHousingOverrideSchema.nullable().optional(),
  statePensionAge: z.number().int().min(50).max(85).nullable().optional(),
  statePensionAnnualForecastGbp: Money.nullable().optional(),
  statePensionQualifyingYears: z.number().int().min(0).max(50).nullable().optional(),
  growthRates: RetirementGrowthRatesSchema.optional(),
  inflationRate: z.number().finite().min(-0.2).max(0.5).optional(),
  cashSavingsNominalRate: z.number().finite().min(-0.2).max(0.5).nullable().optional(),
  realRentGrowthRate: z.number().finite().min(-0.2).max(0.5).optional(),
  excludedAccountIds: z.array(Uuid).max(200).optional(),
  spendingSteps: z
    .array(RetirementSpendingStepSchema)
    .max(MAX_RETIREMENT_SPENDING_STEPS)
    .refine((steps) => steps.every((step, i) => step.fromAge > (steps[i - 1]?.fromAge ?? 0)), {
      message: "Each change must be at a later age than the one before.",
    })
    .optional(),
  finalSalaryPensions: z
    .array(RetirementFinalSalaryPensionSchema)
    .max(MAX_RETIREMENT_FINAL_SALARY_PENSIONS)
    .refine((pensions) => pensions.filter((pension) => pension.paidFromSalary).length <= 1, {
      message: "Payments from salary go into one pension at most.",
    })
    .optional(),
});

const agesInOrder = (v: { retirementAge?: number | null; planToAge?: number | null }) =>
  v.retirementAge === undefined ||
  v.retirementAge === null ||
  v.planToAge === undefined ||
  v.planToAge === null ||
  v.planToAge > v.retirementAge;

const AGE_ORDER = {
  message: "planToAge must be greater than retirementAge",
  path: ["planToAge"],
};

/**
 * Each spending change is after the retirement age and before the age the plan ends, where the same
 * request gives those ages. A later change to an age alone is allowed: the engine then applies a
 * passed change from the start of the plan, and leaves out one after its end.
 */
const stepsInsidePlan = (v: {
  retirementAge?: number | null;
  planToAge?: number | null;
  spendingSteps?: ReadonlyArray<RetirementSpendingStepDto>;
}) =>
  (v.spendingSteps ?? []).every(
    ({ fromAge }) => fromAge > (v.retirementAge ?? 0) && fromAge < (v.planToAge ?? Infinity),
  );

export const UpsertRetirementPlanRequest = RetirementPlanFields.refine(
  agesInOrder,
  AGE_ORDER,
).refine(stepsInsidePlan, {
  message: "Each spending change must be after retirementAge and before planToAge",
  path: ["spendingSteps"],
});
export type UpsertRetirementPlanRequest = z.infer<typeof UpsertRetirementPlanRequest>;

/**
 * A budget line target as the plan details form sets it: each spending line continues or stops
 * in retirement. The form sets no amount of a line's own (`changes`), so an agent never sets a
 * new one; a line saved with one may be sent back with the same amount, which the change handler
 * checks against the saved plan, so a whole target read from get_profile_and_plan can be resent.
 */
const AgentBudgetTargetSchema = z.strictObject({
  kind: z.literal("budget"),
  lineSettings: z
    .array(
      z.strictObject({
        budgetEntryId: Uuid,
        status: z.union([
          z.enum(["continues", "stops"]),
          z.strictObject({ kind: z.literal("changes"), monthlyAmount: Money }),
        ]),
      }),
    )
    .max(200)
    .refine((lines) => new Set(lines.map((l) => l.budgetEntryId)).size === lines.length, {
      message: "Each budget line may appear once.",
    }),
});

/**
 * The retirement plan edit an agent may propose in a change set (`retirement_plan`): the plan
 * details form's own fields and rules. The target is a typed yearly figure, budget lines that
 * continue or stop (as the form's buttons set them), or none. The accounts left out of the plan
 * are listed once each. The housing override, cash savings rate and rent growth are not on the
 * form at all (the form keeps what is saved), so an agent never sets them. Nor does it set the
 * spending changes or the final salary pensions, which are behind switches that are off. Each refused field
 * fails on its own key (`invalid_fields` naming it), never as an unknown key. Whose budget lines
 * and accounts the ids name is checked by the change handler.
 */
export const AgentUpdateRetirementPlanRequest = RetirementPlanFields.pick({
  retirementAge: true,
  planToAge: true,
  statePensionAge: true,
  statePensionQualifyingYears: true,
  growthRates: true,
  inflationRate: true,
})
  .extend({
    // The form's amount parser (parseRetirementAmount) keeps a figure of 0 or more only.
    statePensionAnnualForecastGbp: MoneyNonNegative.nullable().optional(),
    target: z
      .discriminatedUnion("kind", [
        z.strictObject({ kind: z.literal("typed"), yearlyAmount: MoneyNonNegative }),
        AgentBudgetTargetSchema,
      ])
      .nullable()
      .optional(),
    excludedAccountIds: z
      .array(Uuid)
      .max(200)
      .refine((ids) => new Set(ids).size === ids.length, {
        message: "Each account may appear once.",
      })
      .optional(),
    housingOverride: z.never().optional(),
    cashSavingsNominalRate: z.never().optional(),
    realRentGrowthRate: z.never().optional(),
    spendingSteps: z.never().optional(),
    finalSalaryPensions: z.never().optional(),
  })
  .refine(agesInOrder, AGE_ORDER);
export type AgentUpdateRetirementPlanRequest = z.infer<typeof AgentUpdateRetirementPlanRequest>;

/**
 * A saved plan, or the default plan when none has been saved yet: GET never creates a row, so
 * `id`, `createdAt` and `updatedAt` are null (and no ETag is sent) until the first PUT.
 */
export const RetirementPlanDto = z.strictObject({
  id: Uuid.nullable(),
  userId: z.string().min(1),
  retirementAge: z.number().int().nullable(),
  planToAge: z.number().int().nullable(),
  target: RetirementTargetSchema.nullable(),
  housingOverride: RetirementHousingOverrideSchema.nullable(),
  statePensionAge: z.number().int().nullable(),
  statePensionAnnualForecastGbp: ResponseMoney.nullable(),
  statePensionQualifyingYears: z.number().int().nullable(),
  growthRates: RetirementGrowthRatesSchema,
  inflationRate: z.number().finite(),
  cashSavingsNominalRate: z.number().finite().nullable(),
  realRentGrowthRate: z.number().finite(),
  excludedAccountIds: z.array(Uuid),
  /** Left out by a backend older than spending that changes with age: none saved. */
  spendingSteps: z.array(RetirementSpendingStepSchema).default([]),
  /** Left out by an older backend: none saved. */
  finalSalaryPensions: z.array(RetirementFinalSalaryPensionSchema).default([]),
  createdAt: IsoDateTime.nullable(),
  updatedAt: IsoDateTime.nullable(),
});
export type RetirementPlanDto = z.infer<typeof RetirementPlanDto>;

export const RetirementPlanResponse = z.strictObject({
  plan: RetirementPlanDto,
});
export type RetirementPlanResponse = z.infer<typeof RetirementPlanResponse>;
