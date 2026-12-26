import {
  CreateSavingsGoalChangeRequest,
  etagFor,
  IsoDate,
  IsoDateTime,
  MAX_GOALS_PER_ACCOUNT,
  MAX_GOALS_PER_USER,
  UpdateSavingsGoalChangeRequest,
  Uuid,
} from "@flump/api-contract";
import {
  canAccountTakeNewGoal,
  canAccountTakePayoffGoal,
  isPayoffGoal,
} from "@flump/finance-engine";
import type { EntityManager } from "typeorm";
import { z } from "zod";
import type {
  ChangeCall,
  ChangeHandler,
  ChangeScope,
  FieldsRefusal,
  ReviewField,
  ReviewValue,
} from "../../changes/change-handler";
import { dryRunRefusal } from "../../changes/dry-run";
import { memoOverSet } from "../../changes/set-memo";
import type { SetMemo } from "../../changes/set-memo";
import { parseRows } from "../../common/parse-rows";
import { AccountGoal } from "../../entities/account-goal.entity";
import { Account } from "../../entities/account.entity";
import type { JsonObject, JsonValue, StagedChange } from "../../entities/import-batch.entity";
import {
  createGoalIn,
  deleteGoalIn,
  restoreGoalIn,
  storedLabelIn,
  toPublicGoal,
  updateGoalIn,
} from "./goal-writes";

/**
 * A deleted goal, re-parsed before it is put back. Its label is as it was stored (ciphertext under
 * the goal's id when name encryption is on), so the change set never holds it as plain text.
 */
export const SavingsGoalSnapshot = z.strictObject({
  id: Uuid,
  accountId: Uuid,
  targetAmount: z.number().finite().nonnegative().nullable(),
  targetDate: IsoDate.nullable(),
  label: z.string().max(2000).nullable(),
  createdAt: IsoDateTime,
});
export type SavingsGoalSnapshot = z.infer<typeof SavingsGoalSnapshot>;

/** The account of a staged goal add, in lower case, or null. */
function goalAccount(change: StagedChange): string | null {
  const accountId = change.fields?.accountId;
  return typeof accountId === "string" ? accountId.toLowerCase() : null;
}

type Add = z.infer<typeof CreateSavingsGoalChangeRequest>;
type Edit = z.infer<typeof UpdateSavingsGoalChangeRequest>;

/** An edit's undo data. The label is as it was stored, so a change set never holds it as plain text. */
const GoalEditUndo = UpdateSavingsGoalChangeRequest.omit({ label: true }).extend({
  storedLabel: z.string().max(2000).nullable().optional(),
});

const FIELD_FORMATS: ReadonlyArray<[string, ReviewField["format"]]> = [
  ["targetAmount", "money"],
  ["targetDate", "date"],
];

/** The goal's figures. Its label is encrypted, so only the review reads it, live. */
const toPrior = (row: AccountGoal): JsonObject => ({
  accountId: row.accountId,
  targetAmount: row.targetAmount === null ? null : Number(row.targetAmount),
  targetDate: row.targetDate ?? null,
});

const reviewValue = (value: JsonValue | undefined): ReviewValue =>
  typeof value === "string" || typeof value === "number" || value === null ? value : null;

function projectFields(
  change: StagedChange,
  current: JsonObject | null,
  context: JsonObject | null,
): Array<ReviewField> {
  const before = current ?? change.prior ?? {};
  const fields = change.fields ?? {};
  if (change.action === "delete") {
    return FIELD_FORMATS.map(([name, format]) => ({
      name,
      before: reviewValue(before[name] ?? null),
      after: null,
      format,
    }));
  }
  const live: JsonObject = { ...before, label: context?.label ?? null };
  const formats: typeof FIELD_FORMATS = [["label", "text"], ...FIELD_FORMATS];
  return formats.flatMap(([name, format]) =>
    name in fields
      ? [
          {
            name,
            before: change.action === "add" ? null : reviewValue(live[name] ?? null),
            after: reviewValue(fields[name] ?? null),
            format,
          },
        ]
      : [],
  );
}

/** What checkSet reads of the change set (see memoOverSet). */
interface GoalSetMemo {
  /** Goal adds read so far (savings goals and paid-off-by months), in all and by account. */
  total: number;
  perAccount: Map<string, number>;
  /** For each goal add, the goal adds before it, in all and on its account. */
  before: Map<string, { total: number; onAccount: number }>;
  /** The type each account edit of the set gives its account, by account id in lower case. */
  retyped: Map<string, string>;
  /** Paid-off-by month adds (debt_payoff_goal) read so far, by account. */
  datedPerAccount: Map<string, number>;
  /** For each paid-off-by month add, the ones before it on its account. */
  datedBefore: Map<string, number>;
}

/** The two kinds whose adds save an account goal and count towards the goal caps. */
const GOAL_KINDS: ReadonlySet<string> = new Set(["savings_goal", "debt_payoff_goal"]);

const setMemos = new WeakMap<ChangeCall, SetMemo<GoalSetMemo>>();

const readGoalSet = (scope: ChangeScope, change: StagedChange) =>
  memoOverSet<GoalSetMemo>(
    setMemos,
    scope,
    change,
    () => ({
      total: 0,
      perAccount: new Map(),
      before: new Map(),
      retyped: new Map(),
      datedPerAccount: new Map(),
      datedBefore: new Map(),
    }),
    (memo, row) => {
      const type = row.fields?.type;
      if (row.kind === "account" && row.action === "edit" && typeof type === "string") {
        memo.retyped.set((row.targetId ?? "").toLowerCase(), type);
      }
      const accountId = GOAL_KINDS.has(row.kind) && row.action === "add" ? goalAccount(row) : null;
      if (accountId === null) {
        return;
      }
      const onAccount = memo.perAccount.get(accountId) ?? 0;
      memo.before.set(row.ref, { total: memo.total, onAccount });
      memo.total++;
      memo.perAccount.set(accountId, onAccount + 1);
      if (row.kind === "debt_payoff_goal") {
        const dated = memo.datedPerAccount.get(accountId) ?? 0;
        memo.datedBefore.set(row.ref, dated);
        memo.datedPerAccount.set(accountId, dated + 1);
      }
    },
  );

/**
 * The type an account edit of the set gives the account of a goal add, or undefined when no edit
 * of the set changes it. Account edits commit first (commitOrder -1).
 */
export function retypedInSet(
  scope: ChangeScope | undefined,
  change: StagedChange,
): string | undefined {
  const accountId = goalAccount(change);
  return scope && accountId !== null
    ? readGoalSet(scope, change).memo.retyped.get(accountId)
    : undefined;
}

/**
 * The recheck of a goal edit: whether the goal, with the edit's fields over it, is still of the
 * edit's kind (`payoff`: a debt's paid-off-by month) on its account as the commit will find it,
 * the account's type as an account edit of the set gives it or else as saved. An edit staged
 * before the paid-off-by kinds existed, or on an account the set retypes (debt to saver, or the
 * other way), is refused `retyped_in_set` rather than saved to the wrong page.
 */
export async function goalKindRefusal(
  em: EntityManager,
  userId: string,
  change: StagedChange,
  scope: ChangeScope,
  payoff: boolean,
): Promise<FieldsRefusal | null> {
  if (change.action !== "edit" || !change.prior) {
    return null;
  }
  const accountId = String(change.prior.accountId ?? "").toLowerCase();
  const type =
    readGoalSet(scope, change).memo.retyped.get(accountId) ??
    (await accountTypeOf(em, userId, accountId));
  const merged = { ...change.prior, ...change.fields };
  const goal = {
    targetAmount: typeof merged.targetAmount === "number" ? merged.targetAmount : null,
    targetDate: typeof merged.targetDate === "string" ? merged.targetDate : null,
  };
  return isPayoffGoal(goal, type) === payoff
    ? null
    : { code: "retyped_in_set", field: "accountId" };
}

/**
 * The rules over the set for a goal add of either kind: a second paid-off-by month on one debt
 * waits (`dated`: the add is one), and the caps over every goal add before this one in the set,
 * with the goals saved now: each add alone fits, but the commit saves them one after another.
 */
export async function goalSetRefusal(
  em: EntityManager,
  userId: string,
  change: StagedChange,
  scope: ChangeScope,
  dated: boolean,
): Promise<FieldsRefusal | null> {
  const accountId = goalAccount(change);
  if (accountId === null) {
    return null;
  }
  const { memo } = readGoalSet(scope, change);
  // The row staging checks is not in the memo yet, so every add read so far is before it.
  const datedEarlier = memo.datedBefore.get(change.ref) ?? memo.datedPerAccount.get(accountId) ?? 0;
  if (dated && datedEarlier > 0) {
    return { code: "locked" };
  }
  const earlier = memo.before.get(change.ref) ?? {
    total: memo.total,
    onAccount: memo.perAccount.get(accountId) ?? 0,
  };
  if (earlier.total === 0) {
    return null;
  }
  const counts = await savedGoalCounts(em, userId, accountId, scope);
  return counts.onAccount + earlier.onAccount >= MAX_GOALS_PER_ACCOUNT ||
    counts.onUser + earlier.total >= MAX_GOALS_PER_USER
    ? { code: "locked" }
    : null;
}

/** The type of one of the user's accounts, or undefined when it is not theirs. */
export async function accountTypeOf(
  em: EntityManager,
  userId: string,
  accountId: string,
): Promise<string | undefined> {
  const account = await em
    .getRepository(Account)
    .findOne({ where: { id: accountId.toLowerCase(), userId }, select: { id: true, type: true } });
  return account?.type;
}

/** A goal of the user's with its account's type, or null. */
export async function goalWithType(
  em: EntityManager,
  userId: string,
  goalId: string,
): Promise<{ goal: AccountGoal; type: string | undefined } | null> {
  const goal = await em.getRepository(AccountGoal).findOne({ where: { id: goalId, userId } });
  return goal ? { goal, type: await accountTypeOf(em, userId, goal.accountId) } : null;
}

const GoalTypeRow = z.object({
  id: z.string(),
  target_amount: z.union([z.string(), z.number()]).nullable(),
  target_date: z.string().nullable(),
  type: z.string(),
});

/** The user's goals on open accounts, with the accounts' types, for listIds. */
export async function goalsWithTypes(
  em: EntityManager,
  userId: string,
): Promise<
  Array<{ id: string; targetAmount: number | null; targetDate: string | null; type: string }>
> {
  const rows = parseRows(
    "account-goals.with-types",
    GoalTypeRow,
    await em.query(
      `SELECT "g"."id", "g"."target_amount",
              to_char("g"."target_date", 'YYYY-MM-DD') AS "target_date", "a"."type"
         FROM "account_goals" "g"
         JOIN "accounts" "a" ON "a"."id" = "g"."account_id" AND "a"."user_id" = "g"."user_id"
        WHERE "g"."user_id" = $1 AND "a"."closed_on" IS NULL`,
      [userId],
    ),
  );
  return rows.map((row) => ({
    id: row.id,
    targetAmount: row.target_amount === null ? null : Number(row.target_amount),
    targetDate: row.target_date,
    type: row.type,
  }));
}

/** The goals saved now, on the user and per account, read once per call (ChangeScope.call). */
const countsByCall = new WeakMap<
  ChangeCall,
  { onUser: Promise<number>; onAccount: Map<string, Promise<number>> }
>();

async function savedGoalCounts(
  em: EntityManager,
  userId: string,
  accountId: string,
  scope: ChangeScope,
): Promise<{ onUser: number; onAccount: number }> {
  const goals = em.getRepository(AccountGoal);
  let held = countsByCall.get(scope.call);
  if (!held) {
    held = { onUser: goals.count({ where: { userId } }), onAccount: new Map() };
    countsByCall.set(scope.call, held);
  }
  let onAccount = held.onAccount.get(accountId);
  if (!onAccount) {
    onAccount = goals.count({ where: { accountId, userId } });
    held.onAccount.set(accountId, onAccount);
  }
  return { onUser: await held.onUser, onAccount: await onAccount };
}

export const savingsGoalHandler: ChangeHandler<Add, Edit, SavingsGoalSnapshot> = {
  kind: "savings_goal",
  shortIdKind: "goal",
  actions: ["add", "edit", "delete"],
  refFields: { accountId: "account" },
  takesStagedAdds: true,
  addSchema: CreateSavingsGoalChangeRequest,
  editSchema: UpdateSavingsGoalChangeRequest,
  snapshotSchema: SavingsGoalSnapshot,

  parentOf(change) {
    const source = change.action === "add" ? change.fields : change.prior;
    const accountId = source?.accountId;
    // Lower case, as staging keys an account's own changes (see balanceHandler.parentOf).
    return typeof accountId === "string" ? { kind: "account", id: accountId.toLowerCase() } : null;
  },

  // A debt's paid-off-by month is a goal row too, but the Debt page's: it is a debt_payoff_goal
  // change (the "debt" data set), never this kind's. Savings goals saved on a debt with an
  // amount, before paid-off-by months, stay here.
  async listIds(em, userId) {
    return (await goalsWithTypes(em, userId)).filter((goal) => !isPayoffGoal(goal, goal.type));
  },

  async loadForStage(em, userId, targetId) {
    const found = await goalWithType(em, userId, targetId);
    if (!found || isPayoffGoal(toPublicGoal(found.goal), found.type)) {
      return null;
    }
    return { etag: etagFor(found.goal.updatedAt), prior: toPrior(found.goal) };
  },

  async checkFields(em, userId, change) {
    const sent = Object.keys(change.fields);
    if (change.action === "add") {
      const { accountId, ...goal } = change.fields;
      // A card, loan or mortgage takes a paid-off-by month (debt_payoff_goal), not a savings
      // goal.
      if (canAccountTakePayoffGoal(await accountTypeOf(em, userId, accountId))) {
        return { field: "accountId" };
      }
      // The form's rules read the account (its type, the caps): the write is tried in a
      // rolled-back savepoint.
      return dryRunRefusal(em, sent, (sp) =>
        createGoalIn(sp, userId, accountId.toLowerCase(), goal),
      );
    }
    // An older goal with an amount on a debt never becomes its paid-off-by month here.
    const type = await accountTypeOf(em, userId, String(change.prior.accountId ?? ""));
    const amount =
      change.fields.targetAmount !== undefined
        ? change.fields.targetAmount
        : (change.prior.targetAmount ?? null);
    const date =
      change.fields.targetDate !== undefined
        ? change.fields.targetDate
        : (change.prior.targetDate ?? null);
    if (canAccountTakePayoffGoal(type) && amount === null && date !== null) {
      return { field: "targetAmount" in change.fields ? "targetAmount" : "targetDate" };
    }
    // The stored label (a goal is never left with nothing set) is read by the write itself.
    return dryRunRefusal(em, sent, (sp) =>
      updateGoalIn(sp, userId, change.targetId, change.fields, change.expected),
    );
  },

  async recheck(em, userId, change, scope) {
    return goalKindRefusal(em, userId, change, scope, false);
  },

  async checkSet(em, userId, change, scope) {
    // Rules over the set the form never meets, since it saves one goal at a time.
    if (change.action !== "add") {
      return null;
    }
    // A type change of the same account in the set to a type that takes no savings goal: account
    // edits commit first, so the add would find the account no longer takes one.
    const retyped = retypedInSet(scope, change);
    if (retyped !== undefined && !canAccountTakeNewGoal(retyped)) {
      return { code: "retyped_in_set", field: "accountId" };
    }
    return goalSetRefusal(em, userId, change, scope, false);
  },

  async findDuplicate(em, userId, fields) {
    if ((fields.targetAmount ?? null) === null && (fields.targetDate ?? null) === null) {
      return false;
    }
    // Same account, same amount and same date.
    const count = await em
      .getRepository(AccountGoal)
      .createQueryBuilder("g")
      .where('"g"."user_id" = :userId', { userId })
      .andWhere('"g"."account_id" = :accountId', { accountId: fields.accountId.toLowerCase() })
      .andWhere('"g"."target_amount" IS NOT DISTINCT FROM CAST(:amount AS numeric)', {
        amount: fields.targetAmount ?? null,
      })
      .andWhere('"g"."target_date" IS NOT DISTINCT FROM CAST(:date AS date)', {
        date: fields.targetDate ?? null,
      })
      .getCount();
    return count > 0;
  },

  async applyAdd(em, userId, fields) {
    const { accountId, ...goal } = fields;
    const saved = await createGoalIn(em, userId, accountId.toLowerCase(), goal);
    return { id: saved.id, updatedAt: saved.updatedAt };
  },

  async applyEdit(em, userId, id, fields, expected) {
    const label = fields.label === undefined ? undefined : await storedLabelIn(em, userId, id);
    const saved = await updateGoalIn(em, userId, id, fields, expected);
    return {
      updatedAt: saved.updatedAt,
      ...(label !== undefined && { undo: { storedLabel: label } }),
    };
  },

  editSnapshot(prior, { label: _, ...edited }, applied) {
    const snapshot: JsonObject = {};
    for (const key of Object.keys(edited)) {
      snapshot[key] = prior[key] ?? null;
    }
    if (applied?.storedLabel !== undefined) {
      snapshot.storedLabel = applied.storedLabel;
    }
    return snapshot;
  },

  async undoEdit(em, userId, id, raw, expected) {
    const { storedLabel, ...fields } = GoalEditUndo.parse(raw);
    if (storedLabel !== undefined) {
      // First, as a goal may have had nothing but its name, and is never left with nothing set.
      await em.query(`UPDATE "account_goals" SET "label" = $3 WHERE "id" = $1 AND "user_id" = $2`, [
        id,
        userId,
        storedLabel,
      ]);
    }
    const saved = await updateGoalIn(em, userId, id, fields, expected);
    return { updatedAt: saved.updatedAt };
  },

  async applyDelete(em, userId, id, expected) {
    const { goal, storedLabel } = await deleteGoalIn(em, userId, id, expected);
    return {
      snapshot: {
        id: goal.id,
        accountId: goal.accountId,
        targetAmount: goal.targetAmount === null ? null : Number(goal.targetAmount),
        targetDate: goal.targetDate ?? null,
        label: storedLabel,
        createdAt: goal.createdAt.toISOString(),
      },
    };
  },

  async restore(em, userId, raw) {
    return restoreGoalIn(em, userId, SavingsGoalSnapshot.parse(raw));
  },

  async reviewContext(em, userId, change, current): Promise<JsonObject | null> {
    const source = change.action === "add" ? change.fields : (current ?? change.prior);
    const accountId = source?.accountId;
    if (typeof accountId !== "string" || !Uuid.safeParse(accountId).success) {
      return null;
    }
    // The live account name and goal label, read for the page only: both are encrypted columns,
    // so the change set never stores them.
    const account = await em.getRepository(Account).findOne({
      where: { id: accountId.toLowerCase(), userId },
      select: { id: true, name: true },
    });
    const goal = change.targetId
      ? await em.getRepository(AccountGoal).findOne({
          where: { id: change.targetId, userId },
          select: { id: true, label: true },
        })
      : null;
    return { accountName: account?.name ?? null, label: goal?.label ?? null };
  },

  project(change, current, context) {
    const label = change.action === "add" ? change.fields?.label : context?.label;
    const accountName = context?.accountName;
    const title =
      typeof label === "string" && label.trim() !== ""
        ? label
        : typeof accountName === "string"
          ? accountName
          : "";
    return { title: title.trim(), fields: projectFields(change, current, context ?? null) };
  },
};
