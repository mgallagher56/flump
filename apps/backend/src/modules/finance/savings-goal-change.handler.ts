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
import { canAccountTakeNewGoal } from "@flump/finance-engine";
import { z } from "zod";
import type { ChangeHandler, ReviewField, ReviewValue } from "../../changes/change-handler";
import { dryRunRefusal } from "../../changes/dry-run";
import { AccountGoal } from "../../entities/account-goal.entity";
import { Account } from "../../entities/account.entity";
import type { JsonObject, JsonValue, StagedChange } from "../../entities/import-batch.entity";
import { createGoalIn, deleteGoalIn, restoreGoalIn, updateGoalIn } from "./goal-writes";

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

const FIELD_FORMATS: ReadonlyArray<[string, ReviewField["format"]]> = [
  ["targetAmount", "money"],
  ["targetDate", "date"],
];

/** The goal's figures as the review page shows them; never its label. */
const toPrior = (row: AccountGoal): JsonObject => ({
  accountId: row.accountId,
  targetAmount: row.targetAmount === null ? null : Number(row.targetAmount),
  targetDate: row.targetDate ?? null,
});

const reviewValue = (value: JsonValue | undefined): ReviewValue =>
  typeof value === "string" || typeof value === "number" || value === null ? value : null;

function projectFields(change: StagedChange, current: JsonObject | null): Array<ReviewField> {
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
  return FIELD_FORMATS.flatMap(([name, format]) =>
    name in fields
      ? [
          {
            name,
            before: change.action === "add" ? null : reviewValue(before[name] ?? null),
            after: reviewValue(fields[name] ?? null),
            format,
          },
        ]
      : [],
  );
}

export const savingsGoalHandler: ChangeHandler<Add, Edit, SavingsGoalSnapshot> = {
  kind: "savings_goal",
  shortIdKind: "goal",
  actions: ["add", "edit", "delete"],
  refFields: { accountId: "account" },
  addSchema: CreateSavingsGoalChangeRequest,
  editSchema: UpdateSavingsGoalChangeRequest,
  snapshotSchema: SavingsGoalSnapshot,

  parentOf(change) {
    const source = change.action === "add" ? change.fields : change.prior;
    const accountId = source?.accountId;
    // Lower case, as staging keys an account's own changes (see balanceHandler.parentOf).
    return typeof accountId === "string" ? { kind: "account", id: accountId.toLowerCase() } : null;
  },

  async listIds(em, userId) {
    return em.getRepository(AccountGoal).find({ where: { userId }, select: { id: true } });
  },

  async loadForStage(em, userId, targetId) {
    const row = await em.getRepository(AccountGoal).findOne({ where: { id: targetId, userId } });
    return row ? { etag: etagFor(row.updatedAt), prior: toPrior(row) } : null;
  },

  async checkFields(em, userId, change) {
    const sent = Object.keys(change.fields);
    // The form's rules read the account (its type, the caps) or the stored label (a goal is never
    // left with nothing set): the write is tried in a rolled-back savepoint.
    if (change.action === "add") {
      const { accountId, ...goal } = change.fields;
      return dryRunRefusal(em, sent, (sp) =>
        createGoalIn(sp, userId, accountId.toLowerCase(), goal),
      );
    }
    return dryRunRefusal(em, sent, (sp) =>
      updateGoalIn(sp, userId, change.targetId, change.fields, change.expected),
    );
  },

  async checkSet(em, userId, change, scope) {
    // Rules over the set the form never meets, since it saves one goal at a time.
    if (change.action !== "add") {
      return null;
    }
    const accountId = goalAccount(change);
    if (accountId === null) {
      return null;
    }
    // A type change of the same account in the set to a type that takes no new goals: account
    // edits commit first, so the add would find the account no longer takes one.
    const retyped = scope.changes.find(
      (c) =>
        c.kind === "account" &&
        c.action === "edit" &&
        c.targetId?.toLowerCase() === accountId &&
        typeof c.fields?.type === "string",
    );
    if (retyped && !canAccountTakeNewGoal(retyped.fields?.type)) {
      return { field: "accountId" };
    }
    // The caps over every goal add before this one in the set, with the goals saved now: each
    // add alone fits, but the commit saves them one after another.
    const at = scope.changes.findIndex((c) => c.ref === change.ref);
    const earlier = (at < 0 ? scope.changes : scope.changes.slice(0, at)).filter(
      (c) => c.kind === "savings_goal" && c.action === "add",
    );
    if (earlier.length === 0) {
      return null;
    }
    const goals = em.getRepository(AccountGoal);
    const onAccount =
      (await goals.count({ where: { accountId, userId } })) +
      earlier.filter((c) => goalAccount(c) === accountId).length;
    const onUser = (await goals.count({ where: { userId } })) + earlier.length;
    return onAccount >= MAX_GOALS_PER_ACCOUNT || onUser >= MAX_GOALS_PER_USER
      ? { code: "locked" }
      : null;
  },

  async findDuplicate(em, userId, fields) {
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
    const saved = await updateGoalIn(em, userId, id, fields, expected);
    return { updatedAt: saved.updatedAt };
  },

  editSnapshot(prior, edited) {
    const snapshot: JsonObject = {};
    for (const key of Object.keys(edited)) {
      snapshot[key] = prior[key] ?? null;
    }
    return snapshot;
  },

  async undoEdit(em, userId, id, raw, expected) {
    const saved = await updateGoalIn(
      em,
      userId,
      id,
      UpdateSavingsGoalChangeRequest.parse(raw),
      expected,
    );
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
    const label = context?.label;
    const accountName = context?.accountName;
    const title =
      typeof label === "string" && label.trim() !== ""
        ? label
        : typeof accountName === "string"
          ? accountName
          : "";
    return { title: title.trim(), fields: projectFields(change, current) };
  },
};
