import { MAX_BUDGET_NAME_LENGTH } from "@flump/finance-engine/budget-dates";
import {
  MAX_PLAN_CHANGES,
  MAX_PLAN_NAME_LENGTH,
  MAX_PLAN_PERCENT,
  planChangeMonthsValid,
} from "@flump/finance-engine/plan-change";
import type { PlanChange as PlanChangeShape } from "@flump/finance-engine/plan-change";
import { z } from "zod";
import {
  EncryptedStoreName,
  hasAtMostTwoDecimals,
  IsoDateTime,
  MoneyNonNegative,
  Uuid,
} from "../primitives.js";
import { BudgetCategory, BudgetFrequency, BudgetMonth } from "./budget.js";

/** A ceiling that stops misuse. The free plan's limit is `FREE_PLAN_LIMITS.savedPlans`. */
export const SAVED_PLANS_MAX = 100;

const LineName = z.string().trim().min(1).max(MAX_BUDGET_NAME_LENGTH);

/** The budget line a change is about: a saved line, or the take-home or housing line. */
export const PlanLineRef = z.union([
  z.strictObject({ entryId: Uuid }),
  z.strictObject({ link: z.enum(["take_home", "housing"]) }),
]);

const Percent = z
  .number()
  .finite()
  .min(-100)
  .max(MAX_PLAN_PERCENT)
  .refine((v) => v !== 0, "must not be 0")
  .refine(hasAtMostTwoDecimals, "at most 2 decimal places");

const ChangeMonths = { fromMonth: BudgetMonth, toMonth: BudgetMonth.nullable() };

export const PlanChange: z.ZodType<PlanChangeShape> = z
  .discriminatedUnion("kind", [
    z.strictObject({
      id: Uuid,
      kind: z.literal("add"),
      name: LineName,
      category: BudgetCategory,
      isIncome: z.boolean(),
      isEssential: z.boolean(),
      amount: MoneyNonNegative,
      frequency: BudgetFrequency,
      startMonth: BudgetMonth,
      endMonth: BudgetMonth.nullable(),
    }),
    z.strictObject({
      id: Uuid,
      kind: z.literal("amount"),
      line: PlanLineRef,
      lineName: z.string().trim().min(1).max(120),
      to: z.union([
        z.strictObject({ amount: MoneyNonNegative, frequency: BudgetFrequency }),
        z.strictObject({ percent: Percent }),
      ]),
      ...ChangeMonths,
    }),
    z.strictObject({
      id: Uuid,
      kind: z.literal("stop"),
      line: PlanLineRef,
      lineName: z.string().trim().min(1).max(120),
      ...ChangeMonths,
    }),
  ])
  .refine(planChangeMonthsValid, "the last month must be the first month or later");
export type PlanChange = z.infer<typeof PlanChange>;

/** A plan as its page saves it: the same fields to add one and to change one. */
export const SavePlanRequest = z.strictObject({
  name: EncryptedStoreName.max(MAX_PLAN_NAME_LENGTH),
  changes: z
    .array(PlanChange)
    .min(1)
    .max(MAX_PLAN_CHANGES)
    .refine(
      (changes) => new Set(changes.map(({ id }) => id)).size === changes.length,
      "each change needs an id of its own",
    ),
});
export type SavePlanRequest = z.infer<typeof SavePlanRequest>;

export const PlanDto = z.strictObject({
  id: Uuid,
  name: z.string(),
  /** In the order they were typed. Empty once every change has been used in the budget. */
  changes: z.array(PlanChange),
  createdAt: IsoDateTime,
  updatedAt: IsoDateTime,
});
export type PlanDto = z.infer<typeof PlanDto>;

/** GET /plans: the caller's plans, last edited first. */
export const PlanListResponse = z.strictObject({ plans: z.array(PlanDto) });
export type PlanListResponse = z.infer<typeof PlanListResponse>;
export const PlanResponse = z.strictObject({ plan: PlanDto });
export type PlanResponse = z.infer<typeof PlanResponse>;
export const PlanRemovedResponse = z.strictObject({ id: Uuid });
export type PlanRemovedResponse = z.infer<typeof PlanRemovedResponse>;
