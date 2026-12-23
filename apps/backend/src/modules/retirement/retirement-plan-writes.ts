import type { UpsertRetirementPlanRequest } from "@flump/api-contract";
import { BadRequestException } from "@nestjs/common";
import type { EntityManager } from "typeorm";
import { accountDeletedException } from "../../auth/recent-login";
import { claimVersion, preconditionFailed } from "../../contract/etag";
import { RetirementPlan } from "../../entities/retirement-plan.entity";
import { isErasedIn } from "../privacy/erased-in";

/**
 * The retirement plan's writes, each in the caller's transaction (`em`), so the plan details form
 * (RetirementService) and a change set's commit and undo save a plan by exactly the same rules.
 */

export const DEFAULT_GROWTH_RATES = {
  lower: 0.02,
  middle: 0.05,
  higher: 0.08,
} as const;

export const AGE_ORDER_MESSAGE = "planToAge must be greater than retirementAge.";

/** The columns a PUT may set; a request writes only the ones it carries. */
const PLAN_FIELDS = [
  "retirementAge",
  "planToAge",
  "target",
  "housingOverride",
  "statePensionAge",
  "statePensionAnnualForecastGbp",
  "statePensionQualifyingYears",
  "growthRates",
  "inflationRate",
  "cashSavingsNominalRate",
  "realRentGrowthRate",
  "excludedAccountIds",
  "spendingSteps",
  "finalSalaryPensions",
] as const satisfies ReadonlyArray<keyof UpsertRetirementPlanRequest & keyof RetirementPlan>;

export type PlanFields = Pick<RetirementPlan, (typeof PLAN_FIELDS)[number]>;

/** The plan a person has before saving anything (and the base of their first saved row). */
export const defaultPlanFields = (): PlanFields => ({
  retirementAge: null,
  planToAge: null,
  target: null,
  housingOverride: null,
  statePensionAge: null,
  statePensionAnnualForecastGbp: null,
  statePensionQualifyingYears: null,
  growthRates: { ...DEFAULT_GROWTH_RATES },
  inflationRate: 0.02,
  cashSavingsNominalRate: null,
  realRentGrowthRate: 0,
  excludedAccountIds: [],
  spendingSteps: [],
  finalSalaryPensions: [],
});

/** True when the ages are in the order the form asks (the money lasts past retirement). */
export const agesInOrder = (retirementAge: number | null, planToAge: number | null): boolean =>
  retirementAge === null || planToAge === null || planToAge > retirementAge;

function assertAgeOrder(retirementAge: number | null, planToAge: number | null): void {
  if (!agesInOrder(retirementAge, planToAge)) {
    throw new BadRequestException(AGE_ORDER_MESSAGE);
  }
}

type PlanField = (typeof PLAN_FIELDS)[number];

/** Copies one field onto the patch when the request carries it. */
function copyField<K extends PlanField>(
  patch: Partial<PlanFields>,
  input: UpsertRetirementPlanRequest,
  field: K,
): void {
  const value = input[field];
  if (value !== undefined) {
    patch[field] = value;
  }
}

/** Only the fields the request carries (`undefined` means "leave as saved"). */
function presentFields(input: UpsertRetirementPlanRequest): Partial<PlanFields> {
  const patch: Partial<PlanFields> = {};
  for (const field of PLAN_FIELDS) {
    copyField(patch, input, field);
  }
  return patch;
}

/** A saved plan write: the row after it, and a copy of the row just before it. */
export interface PlanWrite {
  saved: RetirementPlan;
  before: RetirementPlan;
}

/**
 * Saves the fields the request carries on the user's saved plan; null when the user has no plan
 * row (with `expected`, the caller answers 412). With `expected` the version claim comes first,
 * before the row is read: it moves updated_at and locks the row, so a stale ETag writes nothing
 * and no other write lands between the read and the update. Without it the row is read locked.
 * The age order is checked against the locked values.
 */
export async function updatePlanIn(
  em: EntityManager,
  userId: string,
  input: UpsertRetirementPlanRequest,
  expected?: Date,
): Promise<PlanWrite | null> {
  const repo = em.getRepository(RetirementPlan);
  if (expected) {
    const claim = await claimVersion(repo, { user_id: userId }, expected);
    if (claim === "missing") {
      return null;
    }
    if (claim === "stale") {
      throw preconditionFailed();
    }
  }
  const current = await repo.findOne({
    where: { userId },
    lock: { mode: "pessimistic_write" },
  });
  if (!current) {
    return null;
  }
  const patch = presentFields(input);
  assertAgeOrder(
    patch.retirementAge !== undefined ? patch.retirementAge : current.retirementAge,
    patch.planToAge !== undefined ? patch.planToAge : current.planToAge,
  );
  if (Object.keys(patch).length > 0) {
    await repo.update({ id: current.id, userId }, patch);
  }
  const row = await repo.findOneBy({ id: current.id });
  if (!row) {
    throw preconditionFailed();
  }
  return { saved: row, before: current };
}

/**
 * The user's first saved plan: the default plan with the request's fields on top. A plan saved
 * for the user first fails the unique index (`UQ_retirement_plans_user_id`); the caller decides
 * what that means (the form saves the fields on it instead, a change set's commit is a conflict).
 * Never for an erased account (410): the form's first save and a change set's commit both create
 * the row here, so neither brings a plan back for a user whose data was deleted.
 */
export async function createPlanIn(
  em: EntityManager,
  userId: string,
  input: UpsertRetirementPlanRequest,
): Promise<RetirementPlan> {
  if (await isErasedIn(em, userId)) {
    throw accountDeletedException();
  }
  const repo = em.getRepository(RetirementPlan);
  const fields = { ...defaultPlanFields(), ...presentFields(input) };
  assertAgeOrder(fields.retirementAge, fields.planToAge);
  return repo.save(repo.create({ userId, ...fields }));
}

/**
 * Removes the user's saved plan at `expected` only (412 when it has moved on, 404 when there is
 * none), so the plan goes back to the default one. A change set's undo of the plan it created.
 */
export async function deletePlanIn(
  em: EntityManager,
  userId: string,
  expected: Date,
): Promise<void> {
  const repo = em.getRepository(RetirementPlan);
  const claim = await claimVersion(repo, { user_id: userId }, expected);
  if (claim !== "updated") {
    throw preconditionFailed();
  }
  await repo.delete({ userId });
}
