import { randomUUID } from "node:crypto";
import type { EntityManager, EntityTarget, ObjectLiteral, QueryDeepPartialEntity } from "typeorm";
import { z } from "zod";
import type { BatchRevert, RevertOutcome } from "./change-handler";

/**
 * Shared pieces of the change-set commit's batch adds and of their batch undo (see
 * ChangeHandler.applyAdds and ChangeHandler.revertBatch), for kinds whose add is a plain INSERT of
 * the row the one-record write would save, and whose add's undo is a delete at the version the
 * add wrote.
 */

/** What the INSERT returns for each row. */
const InsertedRows = z.array(z.object({ id: z.string(), updated_at: z.date() }));

/**
 * At most this many rows an INSERT. A row binds one parameter a column it sets (16 at most for
 * the kinds that use this), so a chunk stays well inside Postgres's 65,535.
 */
const INSERT_CHUNK = 1000;

/**
 * Inserts the rows, in order, in one INSERT a thousand rows, and returns each row's id and
 * version in the same order. A column a row leaves out takes its default, as a one-record save
 * leaves it.
 *
 * The ids are made here (random UUIDs, as the columns' defaults make them) and each returned row
 * is matched to its input by id: SQL does not promise RETURNING gives the rows in VALUES order.
 */
export async function insertRowsIn<T extends ObjectLiteral>(
  em: EntityManager,
  entity: EntityTarget<T>,
  rows: ReadonlyArray<QueryDeepPartialEntity<T>>,
): Promise<Array<{ id: string; updatedAt: Date }>> {
  const out: Array<{ id: string; updatedAt: Date }> = [];
  for (let at = 0; at < rows.length; at += INSERT_CHUNK) {
    const chunk = rows.slice(at, at + INSERT_CHUNK).map((row) => ({ ...row, id: randomUUID() }));
    const result = await em
      .getRepository(entity)
      .createQueryBuilder()
      .insert()
      .values(chunk)
      .returning(["id", "updated_at"])
      .execute();
    const versions = new Map(
      InsertedRows.parse(result.raw).map((row) => [row.id.toLowerCase(), row.updated_at]),
    );
    for (const row of chunk) {
      const updatedAt = versions.get(row.id);
      if (updatedAt === undefined) {
        throw new Error("A row of the batch was not inserted");
      }
      out.push({ id: row.id, updatedAt });
    }
  }
  return out;
}

/**
 * A row's version as SQL, as an ETag carries it: its `updated_at` to the millisecond, in the form
 * Date.toISOString() writes (the precision claimVersion compares at).
 */
export const versionSql = (alias: string): string =>
  `to_char(date_trunc('milliseconds', "${alias}"."updated_at") AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`;

/** A row an add's undo would delete, as read under its lock. */
export interface AddedRow {
  id: string;
  /** versionSql of the row. */
  version: string;
  /** True when a rule of the one-record delete refuses the row now (its 409). */
  locked: boolean;
}

/**
 * Which adds the undo removes, in order, from their rows read under lock: each whose row is still
 * there at the version the add wrote and no rule refuses, as the one-record delete at that version
 * would remove it. A row deleted since (its 404), saved since (412) or refused (409) is kept, and
 * a second entry for an id already removed finds it gone, as one at a time would. Returns the
 * answer for each entry and the ids to delete.
 */
export function removableAdds(
  entries: ReadonlyArray<{ id: string; written: Date }>,
  rows: ReadonlyArray<AddedRow>,
) {
  const byId = new Map(rows.map((row) => [row.id.toLowerCase(), row]));
  const ids = new Set<string>();
  const removed = entries.map((entry) => {
    const id = entry.id.toLowerCase();
    const row = byId.get(id);
    if (!row || ids.has(id) || row.locked || row.version !== entry.written.toISOString()) {
      return false;
    }
    ids.add(id);
    return true;
  });
  return { removed, ids: [...ids] };
}

/** The distinct ids of `entries`, in lower case, to read their rows. */
export const distinctIds = (entries: ReadonlyArray<{ id: string }>): Array<string> => [
  ...new Set(entries.map((entry) => entry.id.toLowerCase())),
];

/**
 * A revertBatch for a kind that undoes only adds in a batch (`revertsInBatch: ["add"]`): hands
 * `remove` every add that wrote a version (an add with none is kept, as one at a time keeps it)
 * and reports each entry removed or kept, in order.
 */
export async function revertAddsInBatch(
  entries: ReadonlyArray<BatchRevert>,
  remove: (adds: ReadonlyArray<{ id: string; written: Date }>) => Promise<Array<boolean>>,
  fallback: () => Error,
): Promise<Array<RevertOutcome>> {
  if (entries.some(({ entry }) => entry.action !== "add")) {
    throw fallback();
  }
  const removable = entries.flatMap(({ entry, written }) =>
    written ? [{ id: entry.targetId, written }] : [],
  );
  const removed = await remove(removable);
  let at = 0;
  return entries.map(({ written }) => ({
    outcome: written && removed[at++] ? "removed" : "kept",
    moved: [],
  }));
}

/**
 * A batch duplicate check's answer for each of `count` adds, in order, from the 1-based places
 * (WITH ORDINALITY over the adds' values) of those that matched a record.
 */
export function matchedPlaces(
  count: number,
  found: ReadonlyArray<{ n: string | number }>,
): Array<boolean> {
  const places = new Set(found.map((row) => Number(row.n)));
  return Array.from({ length: count }, (_, i) => places.has(i + 1));
}
