import type { FeatureKey } from "@flump/api-contract";
import { householdRetirementMemberFromPlan } from "@flump/finance-engine";
import type { HouseholdRetirementMember, RetirementPlanResult } from "@flump/finance-engine";
import type { EntityManager } from "typeorm";
import { z } from "zod";
import { parseRows } from "../../common/parse-rows";
import type { KeptRetirementEstimate } from "../../entities/household-member.entity";
import { tryLockUserDataShared } from "../privacy/user-data-lock";
import { computeMemberRetirement, loadRetirementRows } from "./household-retirement-rows";

const KeptRetirementRow = z.object({
  retirement_estimate: z.unknown(),
  retirement_estimate_at: z.date().nullable(),
});

const Band = z.object({ lower: z.number(), middle: z.number(), higher: z.number() });
const KeptEstimate: z.ZodType<KeptRetirementEstimate> = z.object({
  currentAge: z.number(),
  retirementAge: z.number(),
  incomeAfterTaxByYearGbp: z.array(Band).nullable(),
  statePensionAge: z.number().nullable(),
  statePensionYearlyGbp: z.number().nullable(),
});

/**
 * What a member row keeps. An estimate another version of Flump kept in a shape this one cannot
 * read counts as never worked out, so it is replaced on the next read and does not break the view
 * for both members. Nobody can bring that about to start the 30 days again. A time with no estimate
 * (after a reset) still counts.
 */
export function keptRetirementFrom(
  estimate: unknown,
  workedOutAt: Date | null,
): { kept: KeptRetirementEstimate | null; workedOutAt: Date | null } {
  if (estimate === null) {
    return { kept: null, workedOutAt };
  }
  const parsed = KeptEstimate.safeParse(estimate);
  return parsed.success ? { kept: parsed.data, workedOutAt } : { kept: null, workedOutAt: null };
}

/** How long one member's estimate is kept for the household view (owner, 24 December 2026; DPIA 12F). */
const RETIREMENT_KEPT_MS = 30 * 24 * 60 * 60 * 1000;

/** Whether a member's estimate may be worked out again for the household view. */
export const isRetirementEstimateDue = (workedOutAt: Date | null, now: Date): boolean =>
  workedOutAt === null || now.getTime() >= workedOutAt.getTime() + RETIREMENT_KEPT_MS;

/** A member's worked-out plan as it is kept: without whose it is, which depends on who is looking. */
function keptRetirementEstimate(plan: RetirementPlanResult): KeptRetirementEstimate {
  const { addedBy: _whose, ...kept } = householdRetirementMemberFromPlan("you", plan);
  return kept;
}

/**
 * A kept estimate as it stands now. When a year has turned since it was worked out its person is a
 * year older, so two members' estimates kept on different days still line up year by year.
 */
export function keptRetirementMember(
  addedBy: "you" | "other",
  kept: KeptRetirementEstimate,
  workedOutAt: Date,
  now: Date,
): HouseholdRetirementMember {
  const yearsOn = now.getUTCFullYear() - workedOutAt.getUTCFullYear();
  return { ...kept, addedBy, currentAge: kept.currentAge + yearsOn };
}

/**
 * Works one sharing member's estimate out from their own saved rows (computeRetirementPlan, as
 * their own Retirement page does) and keeps it on their row. Their row is held and checked again
 * first, so two reads at once cannot both do it. Skipped while that member's data is being erased
 * or reset. With no estimate nothing is kept, and the next read tries again.
 */
export async function workOutKeptRetirement(
  m: EntityManager,
  memberId: string,
  areas: ReadonlyArray<FeatureKey>,
  now: Date,
): Promise<void> {
  if (!(await tryLockUserDataShared(m, memberId))) {
    return;
  }
  const row = parseRows(
    "household.retirement.kept",
    KeptRetirementRow,
    await m.query(
      `SELECT "retirement_estimate", "retirement_estimate_at" FROM "household_members"
       WHERE "user_id" = $1 AND "shares_retirement_estimate" = true
       FOR NO KEY UPDATE`,
      [memberId],
    ),
  )[0];
  if (!row) {
    return;
  }
  const { workedOutAt } = keptRetirementFrom(row.retirement_estimate, row.retirement_estimate_at);
  if (!isRetirementEstimateDue(workedOutAt, now)) {
    return;
  }
  const { plan } = computeMemberRetirement(await loadRetirementRows(m, memberId), areas, now);
  const kept = plan ? keptRetirementEstimate(plan) : null;
  await m.query(
    `UPDATE "household_members"
     SET "retirement_estimate" = $2::jsonb, "retirement_estimate_at" = $3
     WHERE "user_id" = $1`,
    [memberId, kept && JSON.stringify(kept), kept && now],
  );
}
