import type {
  CreateInvoiceRequest,
  UpdateInvoiceRequest,
  UpdateInvoicingSettingsRequest,
} from "@flump/api-contract";
import { getUkCalendarDate, SELF_EMPLOYED_INCOME_CATEGORY } from "@flump/finance-engine";
import {
  calculateInvoiceTotals,
  checkPaidDate,
  INVOICE_REFUSALS,
  isInvoiceNumberTaken,
  nextInvoiceNumberInSequence,
} from "@flump/finance-engine/invoicing";
import type { PaidDateProblem } from "@flump/finance-engine/invoicing";
import { BadRequestException, ConflictException, NotFoundException } from "@nestjs/common";
import { In } from "typeorm";
import type { EntityManager, Repository } from "typeorm";
import { withChangeRefusal } from "../../changes/change-handler";
import { claimVersion, preconditionFailed } from "../../contract/etag";
import { Invoice } from "../../entities/invoice.entity";
import { InvoicingSettings } from "../../entities/invoicing-settings.entity";
import { TaxRecord } from "../../entities/tax-record.entity";
import { WorkLogEntry } from "../../entities/work-log-entry.entity";
import { isInvoicePayment, taxRecordHasReceipt } from "../tax/tax-writes";

/**
 * The draft invoice and invoicing settings writes, each on a caller's EntityManager.
 * InvoicingService wraps each in its own transaction (the routes behave as before); a change-set
 * commit calls them inside its one transaction, so the draft-only rule, the row locks and the
 * version claim apply there too.
 */

export const DEFAULT_INVOICE_PREFIX = "INV-";
export const DEFAULT_NEXT_SEQUENCE = 1;
export const DEFAULT_PAYMENT_TERMS_DAYS = 30;

export const invoiceNotFound = () =>
  new NotFoundException({
    code: "not_found",
    message: "Invoice not found.",
  });

export const invoiceStateConflict = (message: string) =>
  new ConflictException({
    code: "conflict",
    message,
  });

/**
 * Reads the caller's invoice with a row lock (SELECT ... FOR UPDATE) held until the transaction
 * ends. Every lifecycle change checks the status and then writes, so two concurrent calls must
 * not both pass the check: without the lock, two syncs could each create a TaxRecord, and a void
 * could overwrite a payment. Must be called inside a transaction.
 */
export function findInvoiceForUpdate(
  invoiceRepo: Repository<Invoice>,
  id: string,
  userId: string,
): Promise<Invoice | null> {
  return invoiceRepo.findOne({ where: { id, userId }, lock: { mode: "pessimistic_write" } });
}

/** The caller's invoice locked for a change, at `expected` when given: 404 or 412 otherwise. */
export async function lockInvoiceAt(
  invoiceRepo: Repository<Invoice>,
  id: string,
  userId: string,
  expected?: Date,
): Promise<Invoice> {
  if (expected) {
    const claim = await claimVersion(invoiceRepo, { id, userId }, expected);
    if (claim === "missing") {
      throw invoiceNotFound();
    }
    if (claim === "stale") {
      throw preconditionFailed();
    }
  }
  const invoice = await findInvoiceForUpdate(invoiceRepo, id, userId);
  if (!invoice) {
    throw invoiceNotFound();
  }
  return invoice;
}

/**
 * Locks the caller's work-log rows with these ids (SELECT ... ORDER BY id FOR UPDATE) and returns
 * them as they are now. Every path that links or unlinks entries locks them here, in id order and
 * after the one invoice or settings row it locks, so two requests over the same entries queue
 * instead of deadlocking, and each checks links that cannot change under it. Without this, two
 * requests could both see an entry as free and both claim it. Must be called inside a transaction.
 */
export function lockWorkLogEntries(
  workLogRepo: Repository<WorkLogEntry>,
  userId: string,
  ids: Array<string>,
): Promise<Array<WorkLogEntry>> {
  if (ids.length === 0) {
    return Promise.resolve([]);
  }
  return workLogRepo.find({
    where: { userId, id: In(ids) },
    order: { id: "ASC" },
    lock: { mode: "pessimistic_write" },
  });
}

const pad = (n: number, width: number) => String(n).padStart(width, "0");

/**
 * A calendar date plus whole days, as calendar arithmetic on the YYYY-MM-DD date alone: no clock
 * and no time zone is read (Date.UTC only carries the month and year over).
 */
function addDaysToIsoDate(isoDate: string, days: number): string {
  const [year = 0, month = 1, day = 1] = isoDate.split("-").map(Number);
  const shifted = new Date(Date.UTC(year, month - 1, day + days));
  return `${pad(shifted.getUTCFullYear(), 4)}-${pad(shifted.getUTCMonth() + 1, 2)}-${pad(shifted.getUTCDate(), 2)}`;
}

/** The due date a new invoice gets when none is given: the issue date plus the payment terms. */
export function defaultDueDate(issueDate: string, paymentTermsDays: number): string {
  return addDaysToIsoDate(issueDate, paymentTermsDays);
}

const totalsOf = (entries: ReadonlyArray<WorkLogEntry>, vatRatePct: number | null) =>
  calculateInvoiceTotals(
    entries.map((entry) => ({
      hoursWorked: Number(entry.hoursWorked),
      amount: Number(entry.amount),
    })),
    vatRatePct,
  );

/**
 * A selected work log entry is on another invoice. The route's 409 body is unchanged; a change-set
 * commit reads its code (entry_linked) to tell the user why, apart from a draft that was issued.
 */
const entryLinkedConflict = (message: string) =>
  withChangeRefusal(new ConflictException({ code: "conflict", message }), "entry_linked");

/**
 * Creates the user's invoicing settings row with the defaults if there is none (a concurrent create
 * waits, then skips), so the caller can lock it. Every path that hands out or gives back an invoice
 * number locks this row first, which serialises them per user.
 */
async function ensureSettingsRow(em: EntityManager, userId: string): Promise<void> {
  await em
    .createQueryBuilder()
    .insert()
    .into(InvoicingSettings)
    .values({
      userId,
      defaultHourlyRate: null,
      businessName: null,
      businessAddress: null,
      businessEmail: null,
      vatNumber: null,
      invoicePrefix: DEFAULT_INVOICE_PREFIX,
      nextInvoiceSequence: DEFAULT_NEXT_SEQUENCE,
      defaultPaymentTermsDays: DEFAULT_PAYMENT_TERMS_DAYS,
    })
    .orIgnore()
    .execute();
}

/**
 * The settings row, locked until the transaction ends. Everything that gives an invoice a number
 * holds it, so no two invoices of a user can take the same one. Locked before any invoice row, except
 * when a change set that edits both is undone: Postgres then ends one side, which can be retried.
 */
export async function lockInvoiceNumbering(
  em: EntityManager,
  userId: string,
): Promise<InvoicingSettings> {
  await ensureSettingsRow(em, userId);
  const settings = await em
    .getRepository(InvoicingSettings)
    .findOne({ where: { userId }, lock: { mode: "pessimistic_write" } });
  if (!settings) {
    throw new Error("invoicing settings row missing after insert");
  }
  return settings;
}

/** The numbers of the user's invoices, void ones included, leaving out `exceptId`. */
export async function takenInvoiceNumbers(
  em: EntityManager,
  userId: string,
  exceptId?: string,
): Promise<Array<string>> {
  const rows = await em
    .getRepository(Invoice)
    .find({ where: { userId }, select: { id: true, invoiceNumber: true } });
  return rows.filter((row) => row.id !== exceptId).map((row) => row.invoiceNumber);
}

/** A work log entry a write saved again (to link or unlink it), with its version before and after. */
export interface EntryMove {
  id: string;
  from: Date;
  to: Date;
}

export interface InvoiceWrite {
  invoice: Invoice;
  entries: Array<WorkLogEntry>;
  /** The entries this write linked or unlinked. */
  moved: Array<EntryMove>;
}

/** Saves an entry and notes the move from the version it had to the one saved. */
async function saveEntry(
  workLogRepo: Repository<WorkLogEntry>,
  entry: WorkLogEntry,
  moved: Array<EntryMove>,
): Promise<WorkLogEntry> {
  const from = entry.updatedAt;
  const saved = await workLogRepo.save(entry);
  moved.push({ id: saved.id, from, to: saved.updatedAt });
  return saved;
}

const numberTakenConflict = () =>
  withChangeRefusal(invoiceStateConflict(INVOICE_REFUSALS.numberTaken), "number_taken");

/** The person's own number, which leaves the sequence where it is, or the next free one in it. */
async function numberForNewInvoice(
  em: EntityManager,
  userId: string,
  settings: InvoicingSettings,
  ownNumber: string | undefined,
): Promise<string> {
  const taken = await takenInvoiceNumbers(em, userId);
  if (ownNumber !== undefined) {
    if (isInvoiceNumberTaken(ownNumber, taken)) {
      throw numberTakenConflict();
    }
    return ownNumber.trim();
  }
  const next = nextInvoiceNumberInSequence(
    {
      invoicePrefix: settings.invoicePrefix,
      nextInvoiceSequence: Number(settings.nextInvoiceSequence),
    },
    taken,
  );
  settings.nextInvoiceSequence = next.sequence + 1;
  await em.getRepository(InvoicingSettings).save(settings);
  return next.invoiceNumber;
}

export async function createInvoiceIn(
  em: EntityManager,
  userId: string,
  input: CreateInvoiceRequest,
): Promise<InvoiceWrite> {
  const workLogRepo = em.getRepository(WorkLogEntry);
  const invoiceRepo = em.getRepository(Invoice);

  const uniqueEntryIds = [...new Set(input.workLogEntryIds)];
  if (uniqueEntryIds.length === 0) {
    throw new BadRequestException({
      code: "validation_failed",
      message: "Select at least one work log entry.",
    });
  }

  // The settings row first, then the entries, in id order.
  const settings = await lockInvoiceNumbering(em, userId);
  const entries = await lockWorkLogEntries(workLogRepo, userId, uniqueEntryIds);
  if (entries.length !== uniqueEntryIds.length) {
    throw new BadRequestException({
      code: "validation_failed",
      message: "One or more selected work log entries could not be found.",
    });
  }

  if (entries.some((entry) => entry.invoiceId !== null)) {
    throw entryLinkedConflict(
      "One or more selected work log entries are already linked to an invoice.",
    );
  }

  const invoiceNumber = await numberForNewInvoice(em, userId, settings, input.invoiceNumber);

  const dueDate =
    input.dueDate ?? defaultDueDate(input.issueDate, Number(settings.defaultPaymentTermsDays));

  const totals = totalsOf(entries, input.vatRatePct ?? null);

  const createdInvoice = await invoiceRepo.save(
    invoiceRepo.create({
      userId,
      invoiceNumber,
      status: "draft",
      clientName: input.clientName.trim(),
      clientEmail: input.clientEmail?.trim() || null,
      clientAddress: input.clientAddress?.trim() || null,
      issueDate: input.issueDate,
      dueDate,
      paidDate: null,
      subtotal: totals.subtotal,
      vatRatePct: totals.vatRatePct,
      vatAmount: totals.vatAmount,
      total: totals.total,
      notes: input.notes?.trim() || null,
      taxRecordId: null,
    }),
  );

  const updatedEntries: Array<WorkLogEntry> = [];
  const moved: Array<EntryMove> = [];
  for (const entry of entries) {
    entry.invoiceId = createdInvoice.id;
    updatedEntries.push(await saveEntry(workLogRepo, entry, moved));
  }

  return { invoice: createdInvoice, entries: updatedEntries, moved };
}

export async function updateInvoiceIn(
  em: EntityManager,
  userId: string,
  id: string,
  input: UpdateInvoiceRequest,
  expected?: Date,
): Promise<InvoiceWrite> {
  const workLogRepo = em.getRepository(WorkLogEntry);
  const invoiceRepo = em.getRepository(Invoice);

  if (input.invoiceNumber !== undefined) {
    await lockInvoiceNumbering(em, userId);
  }
  const invoice = await lockInvoiceAt(invoiceRepo, id, userId, expected);

  if (invoice.status !== "draft") {
    throw invoiceStateConflict("Only draft invoices can be edited.");
  }

  if (input.invoiceNumber !== undefined) {
    if (isInvoiceNumberTaken(input.invoiceNumber, await takenInvoiceNumbers(em, userId, id))) {
      throw numberTakenConflict();
    }
    invoice.invoiceNumber = input.invoiceNumber.trim();
  }

  let entries = await workLogRepo.find({ where: { userId, invoiceId: invoice.id } });
  const moved: Array<EntryMove> = [];

  if (input.workLogEntryIds !== undefined) {
    const uniqueEntryIds = [...new Set(input.workLogEntryIds)];
    if (uniqueEntryIds.length === 0) {
      throw new BadRequestException({
        code: "validation_failed",
        message: "An invoice must contain at least one work log entry.",
      });
    }
    // This invoice's entries and the requested ones, locked together in id order and read
    // again: a link seen before the lock may have changed.
    const locked = await lockWorkLogEntries(workLogRepo, userId, [
      ...new Set([...entries.map((entry) => entry.id), ...uniqueEntryIds]),
    ]);
    entries = locked.filter((entry) => entry.invoiceId === invoice.id);
    const requestedIdSet = new Set(uniqueEntryIds);
    const requestedEntries = locked.filter((entry) => requestedIdSet.has(entry.id));
    if (requestedEntries.length !== uniqueEntryIds.length) {
      throw new BadRequestException({
        code: "validation_failed",
        message: "One or more selected work log entries could not be found.",
      });
    }
    if (
      requestedEntries.some((entry) => entry.invoiceId !== null && entry.invoiceId !== invoice.id)
    ) {
      throw entryLinkedConflict("One or more selected work log entries belong to another invoice.");
    }

    for (const oldEntry of entries) {
      if (!requestedIdSet.has(oldEntry.id)) {
        oldEntry.invoiceId = null;
        await saveEntry(workLogRepo, oldEntry, moved);
      }
    }
    const nextEntries: Array<WorkLogEntry> = [];
    for (const reqEntry of requestedEntries) {
      if (reqEntry.invoiceId !== invoice.id) {
        reqEntry.invoiceId = invoice.id;
        nextEntries.push(await saveEntry(workLogRepo, reqEntry, moved));
      } else {
        nextEntries.push(reqEntry);
      }
    }
    entries = nextEntries;
  }

  if (input.clientName !== undefined) {
    invoice.clientName = input.clientName.trim();
  }
  if (input.clientEmail !== undefined) {
    invoice.clientEmail = input.clientEmail?.trim() || null;
  }
  if (input.clientAddress !== undefined) {
    invoice.clientAddress = input.clientAddress?.trim() || null;
  }
  if (input.issueDate !== undefined) {
    invoice.issueDate = input.issueDate;
  }
  if (input.dueDate !== undefined) {
    invoice.dueDate = input.dueDate;
  }
  if (input.vatRatePct !== undefined) {
    invoice.vatRatePct = input.vatRatePct;
  }
  if (input.notes !== undefined) {
    invoice.notes = input.notes?.trim() || null;
  }

  const totals = totalsOf(entries, invoice.vatRatePct === null ? null : Number(invoice.vatRatePct));

  invoice.subtotal = totals.subtotal;
  invoice.vatRatePct = totals.vatRatePct;
  invoice.vatAmount = totals.vatAmount;
  invoice.total = totals.total;

  const saved = await invoiceRepo.save(invoice);
  return { invoice: saved, entries, moved };
}

/**
 * Deletes a draft invoice and unlinks its entries, returning the invoice as it was and the ids of
 * the entries it held. With `expected`, the delete happens only at that version (412 otherwise);
 * without it, as the DELETE route always has. The number it took is never given back: the
 * sequence only moves forward, so a deleted draft's number is not handed out again.
 */
export async function deleteInvoiceIn(
  em: EntityManager,
  userId: string,
  id: string,
  expected?: Date,
): Promise<{ invoice: Invoice; entryIds: Array<string>; moved: Array<EntryMove> }> {
  const workLogRepo = em.getRepository(WorkLogEntry);
  const invoiceRepo = em.getRepository(Invoice);

  if (expected) {
    const claim = await claimVersion(invoiceRepo, { id, userId }, expected);
    if (claim === "missing") {
      throw invoiceNotFound();
    }
    if (claim === "stale") {
      throw preconditionFailed();
    }
  }

  const invoice = await findInvoiceForUpdate(invoiceRepo, id, userId);
  if (!invoice) {
    throw invoiceNotFound();
  }

  if (invoice.status !== "draft") {
    throw invoiceStateConflict(
      "Only draft invoices can be deleted. Void issued or paid invoices instead.",
    );
  }

  const linked = await workLogRepo.find({ where: { userId, invoiceId: invoice.id } });
  const entries = await lockWorkLogEntries(
    workLogRepo,
    userId,
    linked.map((entry) => entry.id),
  );
  const moved: Array<EntryMove> = [];
  for (const entry of entries) {
    entry.invoiceId = null;
    await saveEntry(workLogRepo, entry, moved);
  }

  await invoiceRepo.delete({ id, userId });
  return { invoice, entryIds: entries.map((entry) => entry.id), moved };
}

/** Held by every issue until its transaction ends, so two issues cannot both pass the monthly limit. */
export async function lockInvoiceIssuing(em: EntityManager, userId: string): Promise<void> {
  await em.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`invoice_issue:${userId}`]);
}

/** Issues a draft with its totals worked out again. The caller checks the plan's monthly limit. */
export async function issueInvoiceIn(
  em: EntityManager,
  userId: string,
  id: string,
  expected?: Date,
  checkLimit?: () => Promise<void>,
): Promise<{ invoice: Invoice; entries: Array<WorkLogEntry> }> {
  const invoiceRepo = em.getRepository(Invoice);
  const invoice = await lockInvoiceAt(invoiceRepo, id, userId, expected);
  if (invoice.status !== "draft") {
    throw invoiceStateConflict("Only draft invoices can be issued.");
  }
  const entries = await em
    .getRepository(WorkLogEntry)
    .find({ where: { userId, invoiceId: invoice.id } });
  if (entries.length === 0) {
    throw invoiceStateConflict("Cannot issue an invoice with no work log entries.");
  }
  await checkLimit?.();
  const totals = totalsOf(entries, invoice.vatRatePct === null ? null : Number(invoice.vatRatePct));
  invoice.status = "issued";
  invoice.issuedAt = new Date();
  invoice.subtotal = totals.subtotal;
  invoice.vatRatePct = totals.vatRatePct;
  invoice.vatAmount = totals.vatAmount;
  invoice.total = totals.total;
  return { invoice: await invoiceRepo.save(invoice), entries };
}

const PAID_DATE_REFUSALS: Record<PaidDateProblem, string> = {
  invalid: "The paid date is not a valid date.",
  beforeIssue: "The paid date cannot be before the issue date.",
  afterToday: "The paid date cannot be after today.",
};

/**
 * Refuses a paid date that is not real, is before the issue date or is after today in the UK
 * (S23 follow-ups ruling 1). Clients show their own lines; this one is for logs and API callers.
 */
export function assertPaidDate(paidDate: string, issueDate: string): void {
  const problem = checkPaidDate(paidDate, issueDate, getUkCalendarDate(new Date()));
  if (problem) {
    throw new BadRequestException({
      code: "validation_failed",
      message: PAID_DATE_REFUSALS[problem],
    });
  }
}

/** Marks an issued invoice as paid. `beforeSave` runs once the rules pass, before the one save. */
export async function markInvoicePaidIn(
  em: EntityManager,
  userId: string,
  id: string,
  paidDate: string,
  expected?: Date,
  beforeSave?: (invoice: Invoice) => Promise<void>,
): Promise<Invoice> {
  const invoiceRepo = em.getRepository(Invoice);
  const invoice = await lockInvoiceAt(invoiceRepo, id, userId, expected);
  if (invoice.status !== "issued") {
    throw invoiceStateConflict("Only issued invoices can be marked as paid.");
  }
  assertPaidDate(paidDate, invoice.issueDate);
  invoice.status = "paid";
  invoice.paidDate = paidDate;
  await beforeSave?.(invoice);
  return invoiceRepo.save(invoice);
}

/** Adds a paid invoice's subtotal to Self Assessment as one-off self-employed income; the record's id. */
export async function addInvoiceToSelfAssessment(
  em: EntityManager,
  userId: string,
  invoice: Invoice,
): Promise<string> {
  const records = em.getRepository(TaxRecord);
  const created = await records.save(
    records.create({
      userId,
      type: "income",
      source: "self-employed",
      category: SELF_EMPLOYED_INCOME_CATEGORY,
      name: `Invoice ${invoice.invoiceNumber} - ${invoice.clientName}`,
      amount: Number(invoice.subtotal),
      frequency: "one-off",
      date: invoice.paidDate ?? invoice.issueDate,
      endDate: null,
      notes: null,
      receiptFilename: null,
      receiptMimeType: null,
      receiptData: null,
      accountId: null,
    }),
  );
  return created.id;
}

export async function syncInvoiceToTaxIn(
  em: EntityManager,
  userId: string,
  id: string,
  expected?: Date,
): Promise<Invoice> {
  const invoiceRepo = em.getRepository(Invoice);
  const invoice = await lockInvoiceAt(invoiceRepo, id, userId, expected);
  if (invoice.status !== "paid") {
    throw invoiceStateConflict("Only paid invoices can be synced to Self Assessment.");
  }
  if (
    invoice.taxRecordId &&
    (await em.getRepository(TaxRecord).findOne({ where: { id: invoice.taxRecordId, userId } }))
  ) {
    return invoice;
  }
  invoice.taxRecordId = await addInvoiceToSelfAssessment(em, userId, invoice);
  return invoiceRepo.save(invoice);
}

export interface InvoiceStatusBefore {
  status: "draft" | "issued" | "paid";
  paidDate: string | null;
  addedIncome?: true;
}

/**
 * Undoes a proposed issue, payment or Self Assessment income at the version it left; back to draft,
 * it leaves the monthly count. Refused when the person added the income, or has changed the record
 * this change added. The record is locked before the invoice, as every payment change locks them.
 */
export async function undoInvoiceStatusIn(
  em: EntityManager,
  userId: string,
  id: string,
  before: InvoiceStatusBefore,
  expected: Date,
): Promise<Invoice> {
  const invoiceRepo = em.getRepository(Invoice);
  const recordRepo = em.getRepository(TaxRecord);
  const read = before.addedIncome
    ? await invoiceRepo.findOne({ where: { id, userId }, select: { id: true, taxRecordId: true } })
    : null;
  const record = read?.taxRecordId
    ? await recordRepo.findOne({
        where: { id: read.taxRecordId, userId },
        lock: { mode: "pessimistic_write" },
      })
    : null;
  const invoice = await lockInvoiceAt(invoiceRepo, id, userId, expected);
  if (
    invoice.taxRecordId !== (record?.id ?? null) ||
    (invoice.status !== "issued" && invoice.status !== "paid")
  ) {
    throw invoiceStateConflict("This invoice has changed since.");
  }
  if (record) {
    const untouched =
      isInvoicePayment(record) &&
      record.updatedAt.getTime() === record.createdAt.getTime() &&
      !(await taxRecordHasReceipt(em, userId, record.id));
    if (!untouched) {
      throw invoiceStateConflict("This invoice's Self Assessment record has changed since.");
    }
    await recordRepo.delete({ id: record.id, userId });
    invoice.taxRecordId = null;
  }
  invoice.status = before.status;
  invoice.paidDate = before.paidDate;
  if (before.status === "draft") {
    invoice.issuedAt = null;
  }
  return invoiceRepo.save(invoice);
}

export async function updateSettingsIn(
  em: EntityManager,
  userId: string,
  input: UpdateInvoicingSettingsRequest,
  expected?: Date,
): Promise<InvoicingSettings> {
  const repo = em.getRepository(InvoicingSettings);

  // The claim comes before the read: it moves updated_at, and a row read before it would save
  // its old version back, so a versioned write would leave the version where it was (and a later
  // write with the same ETag would not get its 412). With no row there is nothing to claim: 412.
  if (expected) {
    const claim = await claimVersion(repo, { userId }, expected);
    if (claim !== "updated") {
      throw preconditionFailed();
    }
  }
  const existing = await repo.findOne({ where: { userId } });

  const target =
    existing ??
    repo.create({
      userId,
      defaultHourlyRate: null,
      businessName: null,
      businessAddress: null,
      businessEmail: null,
      vatNumber: null,
      invoicePrefix: DEFAULT_INVOICE_PREFIX,
      nextInvoiceSequence: DEFAULT_NEXT_SEQUENCE,
      defaultPaymentTermsDays: DEFAULT_PAYMENT_TERMS_DAYS,
    });

  if (input.defaultHourlyRate !== undefined) {
    target.defaultHourlyRate = input.defaultHourlyRate;
  }
  if (input.businessName !== undefined) {
    target.businessName = input.businessName?.trim() || null;
  }
  if (input.businessAddress !== undefined) {
    target.businessAddress = input.businessAddress?.trim() || null;
  }
  if (input.businessEmail !== undefined) {
    target.businessEmail = input.businessEmail?.trim() || null;
  }
  if (input.vatNumber !== undefined) {
    target.vatNumber = input.vatNumber?.trim() || null;
  }
  if (input.invoicePrefix !== undefined) {
    target.invoicePrefix = input.invoicePrefix.trim();
  }
  if (input.nextInvoiceSequence !== undefined) {
    target.nextInvoiceSequence = input.nextInvoiceSequence;
  }
  if (input.defaultPaymentTermsDays !== undefined) {
    target.defaultPaymentTermsDays = input.defaultPaymentTermsDays;
  }

  return repo.save(target);
}
