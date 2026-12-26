import { MAX_GOALS_PER_ACCOUNT, MAX_GOALS_PER_USER } from "@flump/api-contract";
import type { AccountGoalDto, AccountGoalRequest } from "@flump/api-contract";
import { canAccountTakeNewGoal, canAccountTakePayoffGoal } from "@flump/finance-engine";
import { BadRequestException, ConflictException, NotFoundException } from "@nestjs/common";
import type { EntityManager } from "typeorm";
import { z } from "zod";
import { parseRows } from "../../common/parse-rows";
import { claimVersion, preconditionFailed } from "../../contract/etag";
import { AccountGoal } from "../../entities/account-goal.entity";
import { Account } from "../../entities/account.entity";
import { writeName } from "../../security/name-cipher";

/**
 * The account goal rules and writes. AccountGoalService wraps each write as its routes always ran
 * it; a change-set commit calls the `*In(em)` forms inside its one transaction, so a goal saved
 * from a change set obeys exactly the rules of the form.
 */

export function toPublicGoal(row: AccountGoal): AccountGoalDto {
  return {
    id: row.id,
    accountId: row.accountId,
    targetAmount:
      row.targetAmount !== null && row.targetAmount !== undefined ? Number(row.targetAmount) : null,
    targetDate: row.targetDate ?? null,
    label: row.label ?? null,
    createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt),
    updatedAt: row.updatedAt instanceof Date ? row.updatedAt.toISOString() : String(row.updatedAt),
  };
}

/** An empty label is no label. */
const labelOrNull = (label: string | null | undefined): string | null => (label ? label : null);

function hasAnyField(fields: {
  targetAmount: number | null;
  targetDate: string | null;
  label: string | null;
}): boolean {
  return fields.targetAmount !== null || fields.targetDate !== null || fields.label !== null;
}

const emptyGoal = (): BadRequestException =>
  new BadRequestException({
    code: "goal_empty",
    message: "Enter an amount, a date or what the goal is for.",
  });

/** A new goal's fields; a goal with nothing set is refused (400 `goal_empty`). */
export function newGoalFields(input: AccountGoalRequest) {
  const fields = {
    targetAmount: input.targetAmount ?? null,
    targetDate: input.targetDate ?? null,
    label: labelOrNull(input.label),
  };
  if (!hasAnyField(fields)) {
    throw emptyGoal();
  }
  return fields;
}

/** A closed account is £0 for good, so no goal on it can be added or changed; one can be deleted. */
const assertAccountOpen = (account: Pick<Account, "closedOn">): void => {
  if (account.closedOn) {
    throw new ConflictException({
      code: "conflict",
      message: "This account is closed. Reopen it to set or change a goal.",
    });
  }
};

const goalNotFound = () => new NotFoundException("Goal not found");

/** Whether these fields make a paid-off-by goal's shape: a month and no amount. */
const isPayoffShape = (fields: { targetAmount: number | null; targetDate: string | null }) =>
  fields.targetAmount === null && fields.targetDate !== null;

/** The paid-off-by goals on one of the user's accounts, leaving out `exceptId`. */
function countPayoffGoals(em: EntityManager, userId: string, accountId: string, exceptId?: string) {
  const query = em
    .getRepository(AccountGoal)
    .createQueryBuilder("g")
    .where("g.account_id = :accountId AND g.user_id = :userId", { accountId, userId })
    .andWhere("g.target_amount IS NULL AND g.target_date IS NOT NULL");
  return (exceptId ? query.andWhere("g.id <> :exceptId", { exceptId }) : query).getCount();
}

const payoffExists = () =>
  new ConflictException({
    code: "goal_payoff_exists",
    message: "This account already has a paid-off-by month. Change that one instead.",
  });

/**
 * A paid-off-by goal (owner, 18 Dec 2026) is a month and no amount: clearing the whole balance is
 * the amount. Refused with 400 `goal_payoff_fields` otherwise.
 */
function assertPayoffFields(fields: { targetAmount: number | null; targetDate: string | null }) {
  if (fields.targetAmount !== null || fields.targetDate === null) {
    throw new BadRequestException({
      code: "goal_payoff_fields",
      message: "Choose the month to have it paid off by.",
    });
  }
}

/**
 * Serialises the user's writes that add goals (a create, a restored goal or account), so two at
 * once cannot both slip under the per-user cap; released at commit.
 */
export async function lockUserGoals(em: EntityManager, userId: string): Promise<void> {
  await em.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`account_goals:${userId}`]);
}

/**
 * Adds a goal to one of the user's savings or investment accounts (owner, 10 Dec 2026), or a
 * paid-off-by goal to a card, loan or mortgage: a month and no amount, one per debt (owner, 18 Dec
 * 2026). Other account types take no new goals; ones saved before stay and can be changed. A
 * transaction lock keyed on the user, then the account row lock, mean two creates at once (on
 * the same account or on two of the user's accounts) cannot both slip under a cap.
 */
export async function createGoalIn(
  em: EntityManager,
  userId: string,
  accountId: string,
  input: AccountGoalRequest,
): Promise<AccountGoal> {
  const fields = newGoalFields(input);
  const accountRepo = em.getRepository(Account);
  const goalRepo = em.getRepository(AccountGoal);

  // Serialises this user's goal creates for the per-user cap; released at commit.
  await lockUserGoals(em, userId);
  const account = await accountRepo.findOne({
    where: { id: accountId, userId },
    select: { id: true, type: true, closedOn: true },
    lock: { mode: "pessimistic_write" },
  });
  if (!account) {
    throw new NotFoundException("Account not found");
  }
  assertAccountOpen(account);
  const payoff = canAccountTakePayoffGoal(account.type);
  if (!canAccountTakeNewGoal(account.type) && !payoff) {
    throw new BadRequestException({
      code: "goal_account_type",
      message: "Goals can be set on savings, investment, card, loan and mortgage accounts.",
    });
  }
  if (payoff) {
    assertPayoffFields(fields);
    // One paid-off-by month per debt. A goal saved on it earlier with an amount is another kind.
    if ((await countPayoffGoals(em, userId, accountId)) > 0) {
      throw payoffExists();
    }
  }

  const onAccount = await goalRepo.count({ where: { accountId, userId } });
  if (onAccount >= MAX_GOALS_PER_ACCOUNT) {
    throw new ConflictException({
      code: "goal_limit_reached",
      message: `An account can hold up to ${MAX_GOALS_PER_ACCOUNT} goals.`,
    });
  }
  const onUser = await goalRepo.count({ where: { userId } });
  if (onUser >= MAX_GOALS_PER_USER) {
    throw new ConflictException({
      code: "goal_limit_reached",
      message: `You can have up to ${MAX_GOALS_PER_USER} goals.`,
    });
  }

  // The name subscriber encrypts the label on insert, under the id it gives the new row.
  return goalRepo.save(goalRepo.create({ userId, accountId, ...fields }));
}

/**
 * Changes one of the user's goals: a field left out keeps its value, and a goal is never left
 * with nothing set. With `expected`, the version is claimed before the row is read (412 when
 * stale), so the merge never starts from a row another write changed.
 */
export async function updateGoalIn(
  em: EntityManager,
  userId: string,
  goalId: string,
  input: AccountGoalRequest,
  expected?: Date,
): Promise<AccountGoal> {
  const goalRepo = em.getRepository(AccountGoal);
  if (expected) {
    const claim = await claimVersion(goalRepo, { id: goalId, user_id: userId }, expected);
    if (claim === "missing") {
      throw goalNotFound();
    }
    if (claim === "stale") {
      throw preconditionFailed();
    }
  }
  const existing = await goalRepo.findOne({
    where: { id: goalId, userId },
    lock: { mode: "pessimistic_write" },
  });
  if (!existing) {
    throw goalNotFound();
  }
  const account = await em.getRepository(Account).findOne({
    where: { id: existing.accountId, userId },
    select: { id: true, type: true, closedOn: true },
  });
  if (account) {
    assertAccountOpen(account);
  }
  const next = {
    targetAmount:
      input.targetAmount !== undefined ? (input.targetAmount ?? null) : existing.targetAmount,
    targetDate: input.targetDate !== undefined ? (input.targetDate ?? null) : existing.targetDate,
    label: input.label !== undefined ? labelOrNull(input.label) : existing.label,
  };
  if (!hasAnyField(next)) {
    throw emptyGoal();
  }
  // On a debt, a paid-off-by goal stays one (a month and no amount), and an older goal with an
  // amount keeps the rules it was saved under unless it becomes the debt's one paid-off-by goal.
  const wasPayoff = isPayoffShape(existing);
  if ((wasPayoff || isPayoffShape(next)) && account && canAccountTakePayoffGoal(account.type)) {
    if (wasPayoff) {
      assertPayoffFields(next);
    } else if ((await countPayoffGoals(em, userId, existing.accountId, existing.id)) > 0) {
      throw payoffExists();
    }
  }

  // E36 H4: raw SQL, so the label is encrypted here under the goal's own id. The subscriber
  // refuses a values-only update of the label, since it carries no id to check the AAD.
  await em.query(
    `UPDATE "account_goals" SET "target_amount" = $1, "target_date" = $2, "label" = $3,
       "updated_at" = now() WHERE "id" = $4 AND "user_id" = $5`,
    [
      next.targetAmount,
      next.targetDate,
      writeName("account_goals", "label", existing.id, next.label),
      existing.id,
      userId,
    ],
  );
  const reloaded = await goalRepo.findOne({ where: { id: existing.id, userId } });
  return reloaded ?? existing;
}

const StoredLabel = z.object({ label: z.string().nullable() });

/** A goal's label as it is stored, unread: ciphertext when name encryption is on. */
export async function storedLabelIn(
  em: EntityManager,
  userId: string,
  goalId: string,
): Promise<string | null> {
  const [stored] = parseRows(
    "account-goals.stored-label",
    StoredLabel,
    await em.query(`SELECT "label" FROM "account_goals" WHERE "id" = $1 AND "user_id" = $2`, [
      goalId,
      userId,
    ]),
  );
  return stored?.label ?? null;
}

/** A deleted goal, with its label as stored (ciphertext when name encryption is on). */
export interface DeletedGoal {
  goal: AccountGoal;
  storedLabel: string | null;
}

/**
 * Removes one of the user's goals; another user's goal deletes nothing and is a 404. With
 * `expected`, the version is claimed before the row is read (412 when stale). Returns the goal as
 * it was, with its label as stored, so an undo can put it back.
 */
export async function deleteGoalIn(
  em: EntityManager,
  userId: string,
  goalId: string,
  expected?: Date,
): Promise<DeletedGoal> {
  const goalRepo = em.getRepository(AccountGoal);
  if (expected) {
    const claim = await claimVersion(goalRepo, { id: goalId, user_id: userId }, expected);
    if (claim === "missing") {
      throw goalNotFound();
    }
    if (claim === "stale") {
      throw preconditionFailed();
    }
  }
  const goal = await goalRepo.findOne({
    where: { id: goalId, userId },
    lock: { mode: "pessimistic_write" },
  });
  if (!goal) {
    throw goalNotFound();
  }
  const storedLabel = await storedLabelIn(em, userId, goalId);
  await goalRepo.delete({ id: goalId, userId });
  return { goal, storedLabel };
}

/** A deleted goal to put back, as its change-set snapshot holds it. */
export interface GoalRestore {
  id: string;
  accountId: string;
  targetAmount: number | null;
  targetDate: string | null;
  /** As stored: ciphertext under this id when name encryption is on. */
  label: string | null;
  createdAt: string;
}

/**
 * Puts a deleted goal back with its id and creation time, its label as it was stored. `kept`
 * when the id exists again, or its account is no longer the user's.
 */
export async function restoreGoalIn(
  em: EntityManager,
  userId: string,
  restore: GoalRestore,
): Promise<"restored" | "kept"> {
  if (await em.getRepository(AccountGoal).exists({ where: { id: restore.id } })) {
    return "kept";
  }
  // The lock order of a create: the user's goal lock, then the account row.
  await lockUserGoals(em, userId);
  const account = await em.getRepository(Account).findOne({
    where: { id: restore.accountId, userId },
    select: { id: true, type: true },
    lock: { mode: "pessimistic_write" },
  });
  if (!account) {
    return "kept";
  }
  // A debt holds one paid-off-by month: one set since keeps its place.
  if (
    isPayoffShape(restore) &&
    canAccountTakePayoffGoal(account.type) &&
    (await countPayoffGoals(em, userId, restore.accountId)) > 0
  ) {
    return "kept";
  }
  // The caps of the form hold for a goal put back too: one added since may have taken the place.
  const goals = em.getRepository(AccountGoal);
  if (
    (await goals.count({ where: { accountId: restore.accountId, userId } })) >=
      MAX_GOALS_PER_ACCOUNT ||
    (await goals.count({ where: { userId } })) >= MAX_GOALS_PER_USER
  ) {
    return "kept";
  }
  // Raw SQL, so the stored label goes back exactly as it was (the subscriber would encrypt again).
  await em.query(
    `INSERT INTO "account_goals" ("id", "user_id", "account_id", "target_amount", "target_date",
       "label", "created_at", "updated_at")
     VALUES ($1, $2, $3, $4, $5, $6, $7, now())`,
    [
      restore.id,
      userId,
      restore.accountId,
      restore.targetAmount,
      restore.targetDate,
      restore.label,
      restore.createdAt,
    ],
  );
  return "restored";
}
