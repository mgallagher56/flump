import { randomUUID } from "node:crypto";
import type { CreateWorkLogEntryRequest, UpdateWorkLogEntryRequest } from "@flump/api-contract";
import { calculateWorkLogAmount } from "@flump/finance-engine/invoicing";
import { ConflictException, NotFoundException } from "@nestjs/common";
import type { EntityManager } from "typeorm";
import { z } from "zod";
import { claimVersion, preconditionFailed } from "../../contract/etag";
import { Invoice } from "../../entities/invoice.entity";
import { WorkLogEntry } from "../../entities/work-log-entry.entity";

/**
 * The work log writes, each on a caller's EntityManager. InvoicingService wraps each in its own
 * transaction (the routes behave as before); a change-set commit calls them inside its one
 * transaction, so the invoice lock and the version claim apply there too.
 */

const workLogNotFound = () =>
  new NotFoundException({
    code: "not_found",
    message: "Work log entry not found.",
  });

const workLogLockedConflict = (message: string) =>
  new ConflictException({
    code: "conflict",
    message,
  });

/**
 * True when the entry is attached to an invoice that is not void: such an entry cannot be edited
 * or deleted. One rule for the routes, the change-set staging check and the commit.
 */
export async function isWorkLogLocked(
  em: EntityManager,
  userId: string,
  entry: Pick<WorkLogEntry, "invoiceId">,
): Promise<boolean> {
  if (entry.invoiceId === null) {
    return false;
  }
  const linkedInvoice = await em.getRepository(Invoice).findOne({
    where: { id: entry.invoiceId, userId },
  });
  return linkedInvoice?.status !== "void";
}

/**
 * Claims the expected version (404 when the entry is not the user's, 412 when it changed), then
 * reads the entry with a row lock, so an invoice cannot claim it between the check and the write.
 */
async function lockEntry(
  em: EntityManager,
  userId: string,
  id: string,
  expected: Date | undefined,
): Promise<WorkLogEntry> {
  const workLogRepo = em.getRepository(WorkLogEntry);
  if (expected) {
    const claim = await claimVersion(workLogRepo, { id, userId }, expected);
    if (claim === "missing") {
      throw workLogNotFound();
    }
    if (claim === "stale") {
      throw preconditionFailed();
    }
  }
  const existing = await workLogRepo.findOne({
    where: { id, userId },
    lock: { mode: "pessimistic_write" },
  });
  if (!existing) {
    throw workLogNotFound();
  }
  return existing;
}

export async function createWorkLogIn(
  em: EntityManager,
  userId: string,
  input: CreateWorkLogEntryRequest,
): Promise<WorkLogEntry> {
  const workLogRepo = em.getRepository(WorkLogEntry);
  return workLogRepo.save(workLogRepo.create(newWorkLogRow(userId, input)));
}

/** What the INSERT returns for each entry. */
const InsertedRows = z.array(z.object({ id: z.string(), updated_at: z.date() }));

/**
 * At most this many entries an INSERT: 11 parameters each (the id and ten columns), well inside
 * Postgres's 65,535.
 */
const INSERT_CHUNK = 1000;

/**
 * Creates the entries, in order, as createWorkLogIn creates each (the same row), in one INSERT a
 * thousand entries. The change-set commit's batch of work log adds. Returns each entry's id and
 * version, in the same order.
 *
 * The ids are made here (random UUIDs, as the column's default makes them) and each returned row
 * is matched to its entry by id: SQL does not promise RETURNING gives the rows in VALUES order.
 */
export async function createWorkLogsIn(
  em: EntityManager,
  userId: string,
  inputs: ReadonlyArray<CreateWorkLogEntryRequest>,
): Promise<Array<{ id: string; updatedAt: Date }>> {
  const out: Array<{ id: string; updatedAt: Date }> = [];
  for (let at = 0; at < inputs.length; at += INSERT_CHUNK) {
    const rows = inputs
      .slice(at, at + INSERT_CHUNK)
      .map((input) => ({ id: randomUUID(), ...newWorkLogRow(userId, input) }));
    const result = await em
      .getRepository(WorkLogEntry)
      .createQueryBuilder()
      .insert()
      .values(rows)
      .returning(["id", "updated_at"])
      .execute();
    const versions = new Map(
      InsertedRows.parse(result.raw).map((row) => [row.id.toLowerCase(), row.updated_at]),
    );
    for (const row of rows) {
      const updatedAt = versions.get(row.id);
      if (updatedAt === undefined) {
        throw new Error("A work log entry of the batch was not inserted");
      }
      out.push({ id: row.id, updatedAt });
    }
  }
  return out;
}

/**
 * Deletes, for the change-set undo of a batch of work log adds, each entry still at `written`
 * whose invoice is void or gone, as deleteWorkLogIn would delete it one at a time with that
 * version, and keeps the rest: an entry deleted since (deleteWorkLogIn's 404), saved since (412),
 * or attached since to an invoice that is not void (409). Locks the entries first, so no invoice
 * can claim one between the check and the delete. Returns, in order, whether each was removed.
 */
export async function deleteAddedWorkLogsIn(
  em: EntityManager,
  userId: string,
  entries: ReadonlyArray<{ id: string; written: Date }>,
): Promise<Array<boolean>> {
  const ids = [...new Set(entries.map((entry) => entry.id.toLowerCase()))];
  const rows: Array<{ id: string; version: string; locked: boolean }> =
    ids.length === 0
      ? []
      : await em.query(
          `SELECT "w"."id",
                  to_char(date_trunc('milliseconds', "w"."updated_at") AT TIME ZONE 'UTC',
                          'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "version",
                  ("w"."invoice_id" IS NOT NULL
                    AND "i"."status" IS DISTINCT FROM 'void') AS "locked"
             FROM "work_log_entries" "w"
             LEFT JOIN "invoices" "i" ON "i"."id" = "w"."invoice_id" AND "i"."user_id" = $1
            WHERE "w"."user_id" = $1 AND "w"."id" = ANY($2::uuid[])
            ORDER BY "w"."id"
              FOR UPDATE OF "w"`,
          [userId, ids],
        );
  const byId = new Map(rows.map((row) => [row.id, row]));
  const removed = new Set<string>();
  const out = entries.map((entry) => {
    const id = entry.id.toLowerCase();
    const row = byId.get(id);
    // A second entry for an id already removed finds it gone, as one at a time would.
    if (!row || removed.has(id) || row.locked || row.version !== entry.written.toISOString()) {
      return false;
    }
    removed.add(id);
    return true;
  });
  if (removed.size > 0) {
    await em.query(
      `DELETE FROM "work_log_entries" WHERE "user_id" = $1 AND "id" = ANY($2::uuid[])`,
      [userId, [...removed]],
    );
  }
  return out;
}

/** The row createWorkLogIn saves for `input`: trimmed text, the amount from hours and rate. */
function newWorkLogRow(userId: string, input: CreateWorkLogEntryRequest) {
  const amount = calculateWorkLogAmount(input.hoursWorked, input.hourlyRate);
  return {
    userId,
    date: input.date,
    description: input.description.trim(),
    hoursWorked: input.hoursWorked,
    hourlyRate: input.hourlyRate,
    amount,
    clientName: input.clientName?.trim() || null,
    incomeSource: input.incomeSource ?? "self-employed",
    invoiceId: null,
    notes: input.notes?.trim() || null,
  };
}

export async function updateWorkLogIn(
  em: EntityManager,
  userId: string,
  id: string,
  input: UpdateWorkLogEntryRequest,
  expected?: Date,
): Promise<WorkLogEntry> {
  return writeWorkLogFields(em, userId, id, input, expected, null);
}

/**
 * Puts an edited entry's prior fields back at `expected` only, with the amount it had then, as
 * stored: never recalculated, since the stored amount need not equal hours x rate (an older entry,
 * a rounding rule since changed). The change-set undo; the same lock and invoice rule as an edit.
 */
export async function undoWorkLogEditIn(
  em: EntityManager,
  userId: string,
  id: string,
  input: UpdateWorkLogEntryRequest,
  priorAmount: number,
  expected: Date,
): Promise<WorkLogEntry> {
  return writeWorkLogFields(em, userId, id, input, expected, priorAmount);
}

/** An edit's write: `amount` null stores hours x rate, as the form does; a number stores it. */
async function writeWorkLogFields(
  em: EntityManager,
  userId: string,
  id: string,
  input: UpdateWorkLogEntryRequest,
  expected: Date | undefined,
  amount: number | null,
): Promise<WorkLogEntry> {
  const existing = await lockEntry(em, userId, id, expected);
  if (await isWorkLogLocked(em, userId, existing)) {
    throw workLogLockedConflict(
      "This work log entry is attached to an invoice and cannot be edited.",
    );
  }

  if (input.date !== undefined) {
    existing.date = input.date;
  }
  if (input.description !== undefined) {
    existing.description = input.description.trim();
  }
  if (input.hoursWorked !== undefined) {
    existing.hoursWorked = input.hoursWorked;
  }
  if (input.hourlyRate !== undefined) {
    existing.hourlyRate = input.hourlyRate;
  }
  if (input.clientName !== undefined) {
    existing.clientName = input.clientName?.trim() || null;
  }
  if (input.incomeSource !== undefined) {
    existing.incomeSource = input.incomeSource;
  }
  if (input.notes !== undefined) {
    existing.notes = input.notes?.trim() || null;
  }

  existing.amount =
    amount ?? calculateWorkLogAmount(Number(existing.hoursWorked), Number(existing.hourlyRate));

  return em.getRepository(WorkLogEntry).save(existing);
}

/**
 * Deletes the entry and returns it as it was. With `expected`, the delete happens only at that
 * version (412 otherwise), as an edit does; without it, as the DELETE route always has.
 */
export async function deleteWorkLogIn(
  em: EntityManager,
  userId: string,
  id: string,
  expected?: Date,
): Promise<WorkLogEntry> {
  const existing = await lockEntry(em, userId, id, expected);
  if (await isWorkLogLocked(em, userId, existing)) {
    throw workLogLockedConflict(
      "This work log entry is attached to an invoice and cannot be deleted.",
    );
  }
  await em.getRepository(WorkLogEntry).delete({ id, userId });
  return existing;
}
