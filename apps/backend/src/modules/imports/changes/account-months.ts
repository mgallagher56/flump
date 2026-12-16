import { BadRequestException } from "@nestjs/common";
import type { EntityManager } from "typeorm";
import { z } from "zod";
import { parseRows } from "../../../common/parse-rows";
import type { StagedChange } from "../../../entities/import-batch.entity";
import { UUID } from "../../snapshots/snapshot-rules";
import {
  ACCOUNT_CHANGE_MONTHS_CAP,
  ACCOUNT_CHANGES_CAP,
  MAX_ACCOUNT_CHANGE_MONTHS,
  MAX_ACCOUNT_CHANGES,
} from "../imports.types";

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
 * when the set has no such change. Called at commit, on the ticked changes, before any write.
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

/** A row of a staging call as sent, before any check: only what the caps read. */
interface IncomingRow {
  kind: string;
  action: string;
  targetId?: string | undefined;
  fields?: unknown;
}

const isAccountRow = (row: { kind: string }) => row.kind === "account";

/** The type an incoming account edit sends, or undefined when it sends none. */
function sentType(fields: unknown): string | undefined {
  if (typeof fields !== "object" || fields === null || !("type" in fields)) {
    return undefined;
  }
  return typeof fields.type === "string" ? fields.type : undefined;
}

/**
 * The account caps of a staging call, checked before any row is (owner, 16 Dec 2026): the checks
 * try each account edit in a rolled-back savepoint (`accountHandler.checkFields`), and a type
 * change's try re-signs the account's whole history while holding its locks, so a call the caps
 * refuse must be refused before that work, not after it.
 *
 * Counts the change set's staged account changes and every account row of the call against
 * MAX_ACCOUNT_CHANGES. Then, in one read, the months of the accounts they would carry against
 * MAX_ACCOUNT_CHANGE_MONTHS, each account once: the staged ones monthScalingAccountIds names, and
 * the user's accounts the call deletes or sends a type other than their type now. The rows are
 * counted as sent, before the checks drop any, so the caps count at least what staging would store
 * (the rows it accepts are some of these, with the same ids and the type compared with the same
 * row). A month or a type change made by another write after this read is counted at commit.
 */
export async function assertAccountCapsBeforeChecks(
  m: Pick<EntityManager, "query">,
  userId: string,
  existing: ReadonlyArray<StagedChange>,
  incoming: ReadonlyArray<IncomingRow>,
): Promise<void> {
  if (
    existing.filter(isAccountRow).length + incoming.filter(isAccountRow).length >
    MAX_ACCOUNT_CHANGES
  ) {
    throw new BadRequestException(ACCOUNT_CHANGES_CAP);
  }
  const counted = new Set(monthScalingAccountIds(existing));
  const editIds: Array<string> = [];
  const editTypes: Array<string> = [];
  for (const row of incoming) {
    if (!isAccountRow(row) || typeof row.targetId !== "string" || !UUID.test(row.targetId)) {
      continue;
    }
    const id = row.targetId.toLowerCase();
    const type = row.action === "edit" ? sentType(row.fields) : undefined;
    if (row.action === "delete") {
      counted.add(id);
    } else if (type !== undefined) {
      editIds.push(id);
      editTypes.push(type);
    }
  }
  if (counted.size === 0 && editIds.length === 0) {
    return;
  }
  const [row] = parseRows(
    "imports.account-change-months-before-checks",
    MonthsRow,
    await m.query(
      `SELECT count(*)::int AS "months" FROM "account_details" d
        WHERE d."user_id" = $1
          AND d."account_id" IN (
            SELECT a."id" FROM "accounts" a
             WHERE a."user_id" = $1
               AND (a."id" = ANY($2::uuid[])
                    OR EXISTS (SELECT 1 FROM unnest($3::uuid[], $4::text[]) AS e("id", "type")
                                WHERE e."id" = a."id" AND e."type" IS DISTINCT FROM a."type")))`,
      [userId, [...counted], editIds, editTypes],
    ),
  );
  if ((row?.months ?? 0) > MAX_ACCOUNT_CHANGE_MONTHS) {
    throw new BadRequestException(ACCOUNT_CHANGE_MONTHS_CAP);
  }
}
