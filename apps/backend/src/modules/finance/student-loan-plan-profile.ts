import type { EntityManager } from "typeorm";
import { z } from "zod";
import { parseRows } from "../../common/parse-rows";
import { STUDENT_LOAN_PLANS, UserProfile } from "../../entities/user-profile.entity";
import type { StudentLoanPlan } from "../../entities/user-profile.entity";

// System audit slice 6 (PP-7, DB-7, link L30): the profile's `student_loan_plans` is the one home
// for the student loan plan, the fact take-home reads. A Student Loan account also asks for its
// plan (`accounts.student_loan_plan`, kept for the payoff until slice 9). Saving such an account
// writes its plan to the profile when the profile has none, so the user is never asked twice.

const isPlan = (value: string | null | undefined): value is StudentLoanPlan =>
  typeof value === "string" && (STUDENT_LOAN_PLANS as ReadonlyArray<string>).includes(value);

/**
 * The profile's plans after a Student Loan account with `accountPlan` is saved, or undefined
 * when the profile stays as it is.
 * - The profile has none (never answered, null; or said no loan, []): the account's plan. Adding a
 *   loan account is the newer answer than an earlier "no student loan".
 * - The profile already holds a plan: unchanged, even a different one. The profile is the home
 *   the user edits; an account never overwrites it.
 * - Not a Student Loan account, or no valid plan on it: unchanged.
 */
export function profilePlansAfterAccountWrite(
  profilePlans: ReadonlyArray<string> | null | undefined,
  accountType: string | null | undefined,
  accountPlan: string | null | undefined,
): Array<StudentLoanPlan> | undefined {
  if (accountType !== "Student Loan" || !isPlan(accountPlan)) {
    return undefined;
  }
  if (profilePlans && profilePlans.length > 0) {
    return undefined;
  }
  return [accountPlan];
}

/**
 * Applies profilePlansAfterAccountWrite inside the account write's transaction (`manager`), so
 * the account and the profile change together or not at all. It is one conditional UPDATE: the
 * "profile has none" test is in its WHERE, so a Settings save landing at the same moment is never
 * overwritten (no read then write). A user with no profile row matches nothing and gets none: the
 * profile is created on first read, with the plan still on the account. `student_loan_plans` is a
 * simple-array: null is not answered and '' is "no student loan".
 */
export async function writeStudentLoanPlanToProfile(
  manager: EntityManager,
  userId: string,
  account: { type: string; studentLoanPlan: string | null },
): Promise<void> {
  const next = profilePlansAfterAccountWrite(null, account.type, account.studentLoanPlan);
  if (!next) {
    return;
  }
  await manager
    .getRepository(UserProfile)
    .createQueryBuilder()
    .update(UserProfile)
    .set({ studentLoanPlans: next })
    .where("user_id = :userId", { userId })
    .andWhere("(student_loan_plans IS NULL OR student_loan_plans = '')")
    .execute();
}

export const ProfilePlansMove = z.strictObject({
  before: z.string().max(200).nullable(),
  after: z.string().max(200).nullable(),
});
export type ProfilePlansMove = z.infer<typeof ProfilePlansMove>;

const PlansRow = z.object({ plans: z.string().nullable(), version: z.date() });

export async function storedProfilePlans(
  em: EntityManager,
  userId: string,
): Promise<{ plans: string | null; version: Date } | undefined> {
  const [row] = parseRows(
    "finance.profile-plans",
    PlansRow,
    await em.query(
      `SELECT "student_loan_plans" AS "plans", "updated_at" AS "version"
         FROM "user_profiles" WHERE "user_id" = $1`,
      [userId],
    ),
  );
  return row;
}

export async function takeBackProfilePlans(
  em: EntityManager,
  userId: string,
  { before, after }: ProfilePlansMove,
): Promise<void> {
  await em.query(
    `UPDATE "user_profiles" SET "student_loan_plans" = $2, "updated_at" = now()
      WHERE "user_id" = $1 AND "student_loan_plans" IS NOT DISTINCT FROM $3
        AND NOT EXISTS (
          SELECT 1 FROM "accounts" a
           WHERE a."user_id" = $1 AND a."type" = 'Student Loan' AND a."closed_on" IS NULL
             AND a."student_loan_plan" = $3)`,
    [userId, before, after],
  );
}
