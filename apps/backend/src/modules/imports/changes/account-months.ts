import { BadRequestException } from "@nestjs/common";
import type { EntityManager } from "typeorm";
import { z } from "zod";
import { parseRows } from "../../../common/parse-rows";
import type { StagedChange } from "../../../entities/import-batch.entity";
import { UUID } from "../../snapshots/snapshot-rules";
import { ACCOUNT_CHANGE_MONTHS_CAP, MAX_ACCOUNT_CHANGE_MONTHS } from "../imports.types";

/**
 * The accounts a change set changes in a way whose work grows with the account's months, each
 * named once (lower case): a delete (its undo keeps every month, and puts each back) and an edit
 * that changes the type (`accountHandler.applyEdit` reads every month before and after, the write
 * re-signs them in `resignHistoryForType`, and the undo puts each back). An edit that keeps the
 * type reads and writes no month, so it is not counted. The type is the one read at staging
 * (`prior`): an account retyped since fails the commit's version check before anything is saved.
 */
export function monthScalingAccountIds(changes: ReadonlyArray<StagedChange>): Array<string> {
  const ids = new Set<string>();
  for (const change of changes) {
    if (change.kind !== "account" || !change.targetId || !UUID.test(change.targetId)) {
      continue;
    }
    const retypes =
      change.action === "edit" &&
      typeof change.fields?.type === "string" &&
      change.fields.type !== change.prior?.type;
    if (change.action === "delete" || retypes) {
      ids.add(change.targetId.toLowerCase());
    }
  }
  return [...ids];
}

const MonthsRow = z.object({ months: z.number() });

/** The months of balance history the user's accounts `ids` hold together, in one count. */
export async function accountMonths(
  m: Pick<EntityManager, "query">,
  userId: string,
  ids: ReadonlyArray<string>,
): Promise<number> {
  if (ids.length === 0) {
    return 0;
  }
  const [row] = parseRows(
    "imports.account-change-months",
    MonthsRow,
    await m.query(
      `SELECT count(*)::int AS "months" FROM "account_details"
        WHERE "user_id" = $1 AND "account_id" = ANY($2::uuid[])`,
      [userId, ids],
    ),
  );
  return row?.months ?? 0;
}

/**
 * Refuses a change set whose month-scaling account changes (monthScalingAccountIds) carry more than
 * MAX_ACCOUNT_CHANGE_MONTHS months together, with ACCOUNT_CHANGE_MONTHS_CAP. One read, and none
 * when the set has no such change. Called at staging and again at commit, before any write.
 */
export async function assertAccountMonthsBound(
  m: Pick<EntityManager, "query">,
  userId: string,
  changes: ReadonlyArray<StagedChange>,
): Promise<void> {
  const months = await accountMonths(m, userId, monthScalingAccountIds(changes));
  if (months > MAX_ACCOUNT_CHANGE_MONTHS) {
    throw new BadRequestException(ACCOUNT_CHANGE_MONTHS_CAP);
  }
}
