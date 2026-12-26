import { CreateCheckInChangeRequest } from "@flump/api-contract";
import { ConflictException } from "@nestjs/common";
import type { EntityManager } from "typeorm";
import { z } from "zod";
import type { ChangeHandler, ChangeScope, FieldsRefusal } from "../../changes/change-handler";
import type { StagedChange } from "../../entities/import-batch.entity";
import { monthLabel } from "./balance-change.handler";
import {
  accountsWithoutBalance,
  checkInFinishedAt,
  finishCheckInIn,
  unfinishCheckInIn,
} from "./check-in-writes";
import { londonYearMonth, monthKey } from "./london-date";

type Add = z.infer<typeof CreateCheckInChangeRequest>;

const CheckInUndo = z.strictObject({ startedBefore: z.boolean() });
type CheckInUndo = z.infer<typeof CheckInUndo>;

const BalanceFacts = z.object({ accountId: z.string(), month: z.string() });

const monthOf = (change: StagedChange): string | null => {
  const month = change.fields?.month;
  return typeof month === "string" ? month : null;
};

const balancesOf = (staged: ReadonlyArray<StagedChange>, month: string | null) =>
  staged.flatMap((change) => {
    if (change.kind !== "balance") {
      return [];
    }
    const facts = BalanceFacts.safeParse(change.action === "add" ? change.fields : change.prior);
    return facts.success && facts.data.month === month
      ? [{ change, accountId: facts.data.accountId.toLowerCase() }]
      : [];
  });

const accountChanges = (staged: ReadonlyArray<StagedChange>) => {
  const reopened: Array<string> = [];
  const leaving: Array<{ change: StagedChange; accountId: string }> = [];
  for (const change of staged) {
    if (change.kind !== "account" || !change.targetId) {
      continue;
    }
    const accountId = change.targetId.toLowerCase();
    if (change.action === "delete" || change.fields?.closed === true) {
      leaving.push({ change, accountId });
    } else if (change.fields?.closed === false) {
      reopened.push(accountId);
    }
  }
  return { reopened, leaving };
};

async function missingBalances(
  em: EntityManager,
  userId: string,
  month: string,
  scope: ChangeScope,
): Promise<FieldsRefusal | null> {
  const balances = balancesOf(scope.changes, month);
  const deletedIds = balances
    .filter(({ change }) => change.action === "delete")
    .map(({ change }) => Number(change.targetId));
  const { reopened, leaving } = accountChanges(scope.changes);
  const settled = new Set([
    ...balances.filter(({ change }) => change.action === "add").map(({ accountId }) => accountId),
    ...leaving.map(({ accountId }) => accountId),
  ]);
  const without = await accountsWithoutBalance(em, userId, month, { deletedIds, reopened });
  return without.every((id) => settled.has(id)) ? null : { code: "balances_missing" };
}

const onlyAdds = (): never => {
  throw new Error("A check-in is only ever finished");
};

export const checkInHandler: ChangeHandler<Add, never, CheckInUndo> = {
  kind: "check_in",
  shortIdKind: null,
  actions: ["add"],
  apartFromImports: true,
  addSchema: CreateCheckInChangeRequest,
  editSchema: null,
  snapshotSchema: CheckInUndo,

  async listIds() {
    return [];
  },

  async loadForStage() {
    return null;
  },

  async checkFields(_em, _userId, change) {
    return change.action === "add" && change.fields.month === monthKey(londonYearMonth())
      ? null
      : { field: "month" };
  },

  async checkSet(em, userId, change, scope) {
    const month = monthOf(change);
    if (month === null) {
      return null;
    }
    const first = scope.changes.find((c) => c.kind === "check_in" && monthOf(c) === month);
    if (first?.ref !== change.ref || (await checkInFinishedAt(em, userId, month))) {
      return { code: "no_change" };
    }
    return missingBalances(em, userId, month, scope);
  },

  uses(change, staged) {
    return [
      ...balancesOf(staged, monthOf(change)).filter((b) => b.change.action !== "delete"),
      ...accountChanges(staged).leaving,
    ].map((needed) => needed.change.ref);
  },

  async findDuplicate() {
    return false;
  },

  async applyAdd(em, userId, { month }) {
    const finished = await finishCheckInIn(em, userId, month, new Date());
    if (!finished) {
      throw new ConflictException("This check-in is already finished");
    }
    return {
      id: month,
      updatedAt: finished.finishedAt,
      undo: { startedBefore: finished.startedBefore },
    };
  },

  async undoAdd(em, userId, month, undo, finishedAt) {
    await unfinishCheckInIn(em, userId, month, { ...CheckInUndo.parse(undo), finishedAt });
    return {};
  },

  applyEdit: onlyAdds,
  editSnapshot: onlyAdds,
  undoEdit: onlyAdds,
  applyDelete: onlyAdds,
  restore: onlyAdds,

  project(change) {
    const label = monthLabel(monthOf(change) ?? "");
    return {
      title: `Check-in for ${label}`,
      fields: [{ name: "month", before: null, after: label, format: "text" }],
    };
  },
};
