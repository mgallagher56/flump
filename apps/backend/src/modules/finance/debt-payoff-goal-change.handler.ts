import {
  CreateDebtPayoffGoalChangeRequest,
  etagFor,
  IsoDate,
  UpdateDebtPayoffGoalChangeRequest,
  Uuid,
} from "@flump/api-contract";
import { canAccountTakePayoffGoal, isPayoffGoal, payoffGoalTitle } from "@flump/finance-engine";
import { z } from "zod";
import type { ChangeHandler, ReviewField, ReviewValue } from "../../changes/change-handler";
import { dryRunRefusal } from "../../changes/dry-run";
import { AccountGoal } from "../../entities/account-goal.entity";
import { Account } from "../../entities/account.entity";
import type { JsonObject, JsonValue, StagedChange } from "../../entities/import-batch.entity";
import { monthLabel } from "../snapshots/balance-change.handler";
import {
  createGoalIn,
  deleteGoalIn,
  restoreGoalIn,
  toPublicGoal,
  updateGoalIn,
} from "./goal-writes";
import {
  accountTypeOf,
  goalKindRefusal,
  goalSetRefusal,
  goalsWithTypes,
  goalWithType,
  retypedInSet,
  SavingsGoalSnapshot,
} from "./savings-goal-change.handler";

/**
 * A debt's paid-off-by month (owner, 18 Dec 2026): the month a credit card, a loan or a mortgage
 * is to be cleared by, stored as the account's goal with that date and no amount, one per debt. A
 * student loan takes none (it is repaid from income). The Debt page's record, so it is the "debt"
 * data set's, apart from the savings goals (savings_goal), which never see one.
 *
 * Every write goes through goal-writes.ts, so a month saved from a change set keeps the form's
 * rules: one per debt (409 `goal_payoff_exists`, a row error `locked`), a month and no amount, and
 * the goal caps, which savings goals and paid-off-by months share (goalSetRefusal counts both).
 */

type Add = z.infer<typeof CreateDebtPayoffGoalChangeRequest>;
type Edit = z.infer<typeof UpdateDebtPayoffGoalChangeRequest>;

/**
 * An edit's undo snapshot: the month as it was, any day of it (a goal saved before the month-only
 * form can sit on any day), which the edit's own schema (the first of a month) would refuse.
 */
const PayoffEditSnapshot = z.strictObject({ targetDate: IsoDate });

const toPrior = (row: AccountGoal): JsonObject => ({
  accountId: row.accountId,
  targetDate: row.targetDate ?? null,
});

/** A paid-off-by month as the Debt page names it: "March 2027", not a day. */
const reviewValue = (value: JsonValue | undefined): ReviewValue =>
  typeof value === "string" ? monthLabel(value) : null;

function projectFields(change: StagedChange, current: JsonObject | null): Array<ReviewField> {
  const before = current ?? change.prior ?? {};
  const after = change.action === "delete" ? null : reviewValue(change.fields?.targetDate ?? null);
  return [
    {
      name: "targetDate",
      before: change.action === "add" ? null : reviewValue(before.targetDate ?? null),
      after,
      format: "text",
    },
  ];
}

export const debtPayoffGoalHandler: ChangeHandler<Add, Edit, SavingsGoalSnapshot> = {
  kind: "debt_payoff_goal",
  shortIdKind: "goal",
  actions: ["add", "edit", "delete"],
  refFields: { accountId: "account" },
  takesStagedAccounts: true,
  addSchema: CreateDebtPayoffGoalChangeRequest,
  editSchema: UpdateDebtPayoffGoalChangeRequest,
  snapshotSchema: SavingsGoalSnapshot,

  parentOf(change) {
    const source = change.action === "add" ? change.fields : change.prior;
    const accountId = source?.accountId;
    return typeof accountId === "string" ? { kind: "account", id: accountId.toLowerCase() } : null;
  },

  async listIds(em, userId) {
    return (await goalsWithTypes(em, userId)).filter((goal) => isPayoffGoal(goal, goal.type));
  },

  async loadForStage(em, userId, targetId) {
    const found = await goalWithType(em, userId, targetId);
    if (!found || !isPayoffGoal(toPublicGoal(found.goal), found.type)) {
      return null;
    }
    return { etag: etagFor(found.goal.updatedAt), prior: toPrior(found.goal) };
  },

  async checkFields(em, userId, change) {
    const sent = Object.keys(change.fields);
    if (change.action === "edit") {
      return dryRunRefusal(em, sent, (sp) =>
        updateGoalIn(sp, userId, change.targetId, change.fields, change.expected),
      );
    }
    const accountId = change.fields.accountId.toLowerCase();
    const type = await accountTypeOf(em, userId, accountId);
    if (type === undefined) {
      return { field: "accountId" };
    }
    if (!canAccountTakePayoffGoal(type)) {
      // Left to checkSet, which reads the whole set: an account made a card, loan or mortgage
      // earlier in it takes one (account edits are saved first), any other is refused.
      return null;
    }
    return dryRunRefusal(em, sent, (sp) =>
      createGoalIn(sp, userId, accountId, { targetDate: change.fields.targetDate }),
    );
  },

  async recheck(em, userId, change, scope) {
    return goalKindRefusal(em, userId, change, scope, true);
  },

  async checkSet(em, userId, change, scope) {
    if (change.action !== "add") {
      return null;
    }
    // Made a type that takes no paid-off-by month in the set (a saver, a student loan).
    const retyped = retypedInSet(scope, change);
    if (retyped !== undefined && !canAccountTakePayoffGoal(retyped)) {
      return { code: "retyped_in_set", field: "accountId" };
    }
    // Not a card, loan or mortgage, and not made one in the set: the Debt page offers none.
    if (
      retyped === undefined &&
      !canAccountTakePayoffGoal(await accountTypeOf(em, userId, String(change.fields?.accountId)))
    ) {
      return { field: "accountId" };
    }
    return goalSetRefusal(em, userId, change, scope, true);
  },

  async findDuplicate(em, userId, fields) {
    // The debt has a paid-off-by month already: a second is refused at staging, so this matches
    // only the same month on the same debt.
    return em.getRepository(AccountGoal).exists({
      where: {
        userId,
        accountId: fields.accountId.toLowerCase(),
        targetDate: fields.targetDate,
      },
    });
  },

  async applyAdd(em, userId, fields) {
    const saved = await createGoalIn(em, userId, fields.accountId.toLowerCase(), {
      targetDate: fields.targetDate,
    });
    return { id: saved.id, updatedAt: saved.updatedAt };
  },

  async applyEdit(em, userId, id, fields, expected) {
    const saved = await updateGoalIn(em, userId, id, fields, expected);
    return { updatedAt: saved.updatedAt };
  },

  editSnapshot(prior) {
    return { targetDate: prior.targetDate ?? null };
  },

  async undoEdit(em, userId, id, raw, expected) {
    const saved = await updateGoalIn(em, userId, id, PayoffEditSnapshot.parse(raw), expected);
    return { updatedAt: saved.updatedAt };
  },

  async applyDelete(em, userId, id, expected) {
    const { goal, storedLabel } = await deleteGoalIn(em, userId, id, expected);
    return {
      snapshot: {
        id: goal.id,
        accountId: goal.accountId,
        targetAmount: null,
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
    // The live account name, read for the page only: an encrypted column, never stored in the set.
    const account = await em.getRepository(Account).findOne({
      where: { id: accountId.toLowerCase(), userId },
      select: { id: true, name: true },
    });
    return { accountName: account?.name ?? null };
  },

  project(change, current, context) {
    const accountName = context?.accountName;
    const date =
      change.action === "delete"
        ? (current ?? change.prior)?.targetDate
        : change.fields?.targetDate;
    const title =
      typeof accountName === "string" && accountName.trim() !== ""
        ? accountName.trim()
        : payoffGoalTitle(typeof date === "string" ? date : null);
    return { title, fields: projectFields(change, current) };
  },
};
