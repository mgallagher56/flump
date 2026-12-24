import type { CreateWorkLogEntryRequest, UpdateWorkLogEntryRequest } from "@flump/api-contract";
import { calculateWorkLogAmount } from "@flump/finance-engine/invoicing";
import { ConflictException, NotFoundException } from "@nestjs/common";
import type { EntityManager } from "typeorm";
import { distinctIds, insertRowsIn, removableAdds, versionSql } from "../../changes/batch-writes";
import type { AddedRow } from "../../changes/batch-writes";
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

/**
 * Creates the entries, in order, as createWorkLogIn creates each (the same row), in one INSERT a
 * thousand entries (insertRowsIn). The change-set commit's batch of work log adds. Returns each
 * entry's id (the one given, when there is one) and version, in the same order.
 */
export function createWorkLogsIn(
  em: EntityManager,
  userId: string,
  adds: ReadonlyArray<{ fields: CreateWorkLogEntryRequest; id?: string }>,
): Promise<Array<{ id: string; updatedAt: Date }>> {
  return insertRowsIn(
    em,
    WorkLogEntry,
    adds.map(({ fields, id }) => ({ ...newWorkLogRow(userId, fields), ...(id && { id }) })),
  );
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
  const ids = distinctIds(entries);
  const rows: Array<AddedRow> =
    ids.length === 0
      ? []
      : await em.query(
          `SELECT "w"."id", ${versionSql("w")} AS "version",
                  ("w"."invoice_id" IS NOT NULL
                    AND "i"."status" IS DISTINCT FROM 'void') AS "locked"
             FROM "work_log_entries" "w"
             LEFT JOIN "invoices" "i" ON "i"."id" = "w"."invoice_id" AND "i"."user_id" = $1
            WHERE "w"."user_id" = $1 AND "w"."id" = ANY($2::uuid[])
            ORDER BY "w"."id"
              FOR UPDATE OF "w"`,
          [userId, ids],
        );
  const { removed, ids: removable } = removableAdds(entries, rows);
  if (removable.length > 0) {
    await em.query(
      `DELETE FROM "work_log_entries" WHERE "user_id" = $1 AND "id" = ANY($2::uuid[])`,
      [userId, removable],
    );
  }
  return removed;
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
