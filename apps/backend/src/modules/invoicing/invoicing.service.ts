import type {
  ChangeInvoicePaidDateRequest,
  CreateInvoiceRequest,
  CreateWorkLogEntryRequest,
  InvoiceDto,
  InvoiceLineDto,
  InvoiceListQuery,
  InvoicingSettingsDto,
  MarkInvoicePaidRequest,
  UpdateInvoiceRequest,
  UpdateInvoicingSettingsRequest,
  UpdateWorkLogEntryRequest,
  WorkLogEntryDto,
  WorkLogListQuery,
} from "@flump/api-contract";
import {
  getUkCalendarDate,
  getUkTaxYearForDate,
  SELF_EMPLOYED_INCOME_CATEGORY,
} from "@flump/finance-engine";
import {
  calculateInvoiceTotals,
  checkPaidDate,
  INVOICE_REFUSALS,
  INVOICE_RESTORE_REFUSALS,
} from "@flump/finance-engine/invoicing";
import type { PaidDateProblem } from "@flump/finance-engine/invoicing";
import { BadRequestException, Inject, Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { In } from "typeorm";
import type { EntityManager, Repository } from "typeorm";
import { PlanService } from "../../billing/plan.service";
import { claimVersion, preconditionFailed } from "../../contract/etag";
import { keysetPage } from "../../contract/pagination";
import type { Page, PageRequest } from "../../contract/pagination";
import { Invoice } from "../../entities/invoice.entity";
import { InvoicingSettings } from "../../entities/invoicing-settings.entity";
import { TaxRecord } from "../../entities/tax-record.entity";
import { WorkLogEntry } from "../../entities/work-log-entry.entity";
import { isInvoicePayment, taxRecordHasReceipt } from "../tax/tax-writes";
import {
  createInvoiceIn,
  DEFAULT_INVOICE_PREFIX,
  DEFAULT_NEXT_SEQUENCE,
  DEFAULT_PAYMENT_TERMS_DAYS,
  deleteInvoiceIn,
  findInvoiceForUpdate,
  invoiceNotFound,
  invoiceStateConflict,
  lockInvoiceAt,
  lockWorkLogEntries,
  updateInvoiceIn,
  updateSettingsIn,
} from "./invoice-writes";
import { createWorkLogIn, deleteWorkLogIn, updateWorkLogIn } from "./work-log-writes";

interface InvoicingSettingsView {
  settings: InvoicingSettingsDto;
  updatedAt?: Date;
}

interface WorkLogEntryView {
  entry: WorkLogEntryDto;
  updatedAt: Date;
}

interface InvoiceView {
  invoice: InvoiceDto;
  updatedAt: Date;
}

const PAID_DATE_REFUSALS: Record<PaidDateProblem, string> = {
  invalid: "The paid date is not a valid date.",
  beforeIssue: "The paid date cannot be before the issue date.",
  afterToday: "The paid date cannot be after today.",
};

function toInvoicingSettingsDto(row: InvoicingSettings | null): InvoicingSettingsDto {
  if (!row) {
    return {
      id: null,
      defaultHourlyRate: null,
      businessName: null,
      businessAddress: null,
      businessEmail: null,
      vatNumber: null,
      invoicePrefix: DEFAULT_INVOICE_PREFIX,
      nextInvoiceSequence: DEFAULT_NEXT_SEQUENCE,
      defaultPaymentTermsDays: DEFAULT_PAYMENT_TERMS_DAYS,
      createdAt: null,
      updatedAt: null,
    };
  }
  return {
    id: row.id,
    defaultHourlyRate: row.defaultHourlyRate === null ? null : Number(row.defaultHourlyRate),
    businessName: row.businessName ?? null,
    businessAddress: row.businessAddress ?? null,
    businessEmail: row.businessEmail ?? null,
    vatNumber: row.vatNumber ?? null,
    invoicePrefix: row.invoicePrefix,
    nextInvoiceSequence: Number(row.nextInvoiceSequence),
    defaultPaymentTermsDays: Number(row.defaultPaymentTermsDays),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toWorkLogEntryDto(row: WorkLogEntry): WorkLogEntryDto {
  return {
    id: row.id,
    date: row.date,
    description: row.description,
    hoursWorked: Number(row.hoursWorked),
    hourlyRate: Number(row.hourlyRate),
    amount: Number(row.amount),
    clientName: row.clientName ?? null,
    incomeSource: row.incomeSource,
    invoiceId: row.invoiceId ?? null,
    notes: row.notes ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

const byDate = (a: WorkLogEntry, b: WorkLogEntry) =>
  a.date === b.date ? a.id.localeCompare(b.id) : a.date.localeCompare(b.date);

function toInvoiceDto(row: Invoice, entries: Array<WorkLogEntry>): InvoiceDto {
  const sortedEntries = [...entries].sort(byDate);
  const vatRatePct = row.vatRatePct === null ? null : Number(row.vatRatePct);
  const voidedLines = row.status === "void" ? (row.voidedLines ?? null) : null;
  const totals = calculateInvoiceTotals(
    (voidedLines ?? sortedEntries).map((entry) => ({
      hoursWorked: Number(entry.hoursWorked),
      amount: Number(entry.amount),
    })),
    vatRatePct,
  );
  // Voided invoices have unlinked entries (sortedEntries is empty), so they retain their stored figures.
  const useStoredFigures = sortedEntries.length === 0;
  const effectiveDate = row.paidDate ?? row.issueDate;

  return {
    id: row.id,
    invoiceNumber: row.invoiceNumber,
    status: row.status,
    clientName: row.clientName,
    clientEmail: row.clientEmail ?? null,
    clientAddress: row.clientAddress ?? null,
    issueDate: row.issueDate,
    dueDate: row.dueDate,
    paidDate: row.paidDate ?? null,
    taxYear: getUkTaxYearForDate(effectiveDate),
    lineCount: totals.lineCount,
    totalHours: totals.totalHours,
    subtotal: useStoredFigures ? Number(row.subtotal) : totals.subtotal,
    vatRatePct,
    vatAmount: useStoredFigures ? Number(row.vatAmount) : totals.vatAmount,
    total: useStoredFigures ? Number(row.total) : totals.total,
    notes: row.notes ?? null,
    taxRecordId: row.taxRecordId ?? null,
    entries: sortedEntries.map(toWorkLogEntryDto),
    voidedLines,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

const toVoidedLine = (entry: WorkLogEntry): InvoiceLineDto => ({
  date: entry.date,
  description: entry.description,
  hoursWorked: Number(entry.hoursWorked),
  hourlyRate: Number(entry.hourlyRate),
  amount: Number(entry.amount),
  notes: entry.notes ?? null,
});

/**
 * Refuses a paid date that is not real, is before the issue date or is after today in the UK
 * (S23 follow-ups ruling 1). Clients show their own lines; this one is for logs and API callers.
 */
function assertPaidDate(paidDate: string, issueDate: string): void {
  const problem = checkPaidDate(paidDate, issueDate, getUkCalendarDate(new Date()));
  if (problem) {
    throw new BadRequestException({
      code: "validation_failed",
      message: PAID_DATE_REFUSALS[problem],
    });
  }
}

function assertStillMatchesInvoice(record: TaxRecord): void {
  if (!isInvoicePayment(record)) {
    throw invoiceStateConflict(INVOICE_REFUSALS.recordChanged);
  }
}

/** What the service uses of the settings repository. */
type InvoicingSettingsRepo = Pick<Repository<InvoicingSettings>, "findOne" | "manager">;

/** What the service uses of the work log repository. */
type WorkLogRepo = Pick<
  Repository<WorkLogEntry>,
  "create" | "createQueryBuilder" | "find" | "manager" | "save"
>;

/** What the service uses of the invoice repository. */
type InvoiceRepo = Pick<Repository<Invoice>, "createQueryBuilder" | "find" | "findOne" | "manager">;

@Injectable()
export class InvoicingService {
  constructor(
    @InjectRepository(InvoicingSettings)
    private readonly settingsRepository: InvoicingSettingsRepo,
    @InjectRepository(WorkLogEntry)
    private readonly workLogRepository: WorkLogRepo,
    @InjectRepository(Invoice)
    private readonly invoiceRepository: InvoiceRepo,
    @Inject(PlanService) private readonly planService: Pick<PlanService, "assertWithinLimit">,
  ) {}

  async getSettings(userId: string): Promise<InvoicingSettingsView> {
    const row = await this.settingsRepository.findOne({ where: { userId } });
    return {
      settings: toInvoicingSettingsDto(row),
      ...(row && { updatedAt: row.updatedAt }),
    };
  }

  async updateSettings(
    userId: string,
    input: UpdateInvoicingSettingsRequest,
    expected?: Date,
  ): Promise<InvoicingSettingsView> {
    const saved = await this.settingsRepository.manager.transaction((em) =>
      updateSettingsIn(em, userId, input, expected),
    );
    return {
      settings: toInvoicingSettingsDto(saved),
      updatedAt: saved.updatedAt,
    };
  }

  async listWorkLogs(
    userId: string,
    rawQuery: unknown,
    page: PageRequest,
  ): Promise<Page<WorkLogEntryDto>> {
    const query = (rawQuery ?? {}) as Partial<WorkLogListQuery>;
    if (typeof this.workLogRepository.createQueryBuilder === "function") {
      const qb = this.workLogRepository
        .createQueryBuilder("w")
        .where(`"w"."user_id" = :userId`, { userId });
      if (query.fromDate) {
        qb.andWhere(`"w"."date" >= :fromDate`, { fromDate: query.fromDate });
      }
      if (query.toDate) {
        qb.andWhere(`"w"."date" <= :toDate`, { toDate: query.toDate });
      }
      if (query.billed === "true") {
        qb.andWhere(`"w"."invoice_id" IS NOT NULL`);
      } else if (query.billed === "false") {
        qb.andWhere(`"w"."invoice_id" IS NULL`);
      }
      if (query.invoiceId) {
        qb.andWhere(`"w"."invoice_id" = :invoiceId`, { invoiceId: query.invoiceId });
      }
      if (query.incomeSource) {
        qb.andWhere(`"w"."income_source" = :incomeSource`, { incomeSource: query.incomeSource });
      }
      const paged = await keysetPage(
        qb,
        {
          keys: [
            { column: `"w"."date"`, kind: "date" },
            { column: `"w"."id"`, kind: "uuid" },
          ],
          direction: "DESC",
        },
        page,
      );
      return {
        items: paged.items.map(toWorkLogEntryDto),
        nextCursor: paged.nextCursor,
      };
    }

    const rows = await this.workLogRepository.find({ where: { userId } });
    const filtered = rows
      .filter((row) => {
        if (query.fromDate && row.date < query.fromDate) {
          return false;
        }
        if (query.toDate && row.date > query.toDate) {
          return false;
        }
        if (query.billed === "true" && row.invoiceId === null) {
          return false;
        }
        if (query.billed === "false" && row.invoiceId !== null) {
          return false;
        }
        if (query.invoiceId && row.invoiceId !== query.invoiceId) {
          return false;
        }
        if (query.incomeSource && row.incomeSource !== query.incomeSource) {
          return false;
        }
        return true;
      })
      .sort((a, b) => (a.date === b.date ? b.id.localeCompare(a.id) : b.date.localeCompare(a.date)))
      .slice(0, page.limit);

    return {
      items: filtered.map(toWorkLogEntryDto),
      nextCursor: null,
    };
  }

  async createWorkLog(userId: string, input: CreateWorkLogEntryRequest): Promise<WorkLogEntryView> {
    const saved = await this.workLogRepository.manager.transaction((em) =>
      createWorkLogIn(em, userId, input),
    );
    return {
      entry: toWorkLogEntryDto(saved),
      updatedAt: saved.updatedAt,
    };
  }

  async updateWorkLog(
    userId: string,
    id: string,
    input: UpdateWorkLogEntryRequest,
    expected?: Date,
  ): Promise<WorkLogEntryView> {
    const saved = await this.workLogRepository.manager.transaction((em) =>
      updateWorkLogIn(em, userId, id, input, expected),
    );
    return {
      entry: toWorkLogEntryDto(saved),
      updatedAt: saved.updatedAt,
    };
  }

  async deleteWorkLog(userId: string, id: string): Promise<{ id: string }> {
    await this.workLogRepository.manager.transaction((em) => deleteWorkLogIn(em, userId, id));
    return { id };
  }

  async listInvoices(
    userId: string,
    rawQuery: unknown,
    page: PageRequest,
  ): Promise<Page<InvoiceDto>> {
    const query = (rawQuery ?? {}) as Partial<InvoiceListQuery>;
    let invoices: Array<Invoice>;
    let nextCursor: string | null = null;

    if (typeof this.invoiceRepository.createQueryBuilder === "function") {
      const qb = this.invoiceRepository
        .createQueryBuilder("i")
        .where(`"i"."user_id" = :userId`, { userId });
      if (query.status) {
        qb.andWhere(`"i"."status" = :status`, { status: query.status });
      }
      if (query.fromDate) {
        qb.andWhere(`"i"."issue_date" >= :fromDate`, { fromDate: query.fromDate });
      }
      if (query.toDate) {
        qb.andWhere(`"i"."issue_date" <= :toDate`, { toDate: query.toDate });
      }
      const paged = await keysetPage(
        qb,
        {
          keys: [
            { column: `"i"."issue_date"`, kind: "date" },
            { column: `"i"."id"`, kind: "uuid" },
          ],
          direction: "DESC",
        },
        page,
      );
      invoices = paged.items;
      nextCursor = paged.nextCursor;
    } else {
      const all = await this.invoiceRepository.find({ where: { userId } });
      invoices = all
        .filter((inv) => {
          if (query.status && inv.status !== query.status) {
            return false;
          }
          if (query.fromDate && inv.issueDate < query.fromDate) {
            return false;
          }
          if (query.toDate && inv.issueDate > query.toDate) {
            return false;
          }
          return true;
        })
        .sort((a, b) =>
          a.issueDate === b.issueDate
            ? b.id.localeCompare(a.id)
            : b.issueDate.localeCompare(a.issueDate),
        )
        .slice(0, page.limit);
    }

    if (invoices.length === 0) {
      return { items: [], nextCursor: null };
    }

    const invoiceIds = invoices.map((inv) => inv.id);
    const entries = await this.workLogRepository.find({
      where: { userId, invoiceId: In(invoiceIds) },
    });
    const entriesByInvoiceId = new Map<string, Array<WorkLogEntry>>();
    for (const entry of entries) {
      if (!entry.invoiceId) {
        continue;
      }
      const list = entriesByInvoiceId.get(entry.invoiceId) ?? [];
      list.push(entry);
      entriesByInvoiceId.set(entry.invoiceId, list);
    }

    return {
      items: invoices.map((inv) => toInvoiceDto(inv, entriesByInvoiceId.get(inv.id) ?? [])),
      nextCursor,
    };
  }

  async getInvoice(userId: string, id: string): Promise<InvoiceView> {
    const invoice = await this.invoiceRepository.findOne({ where: { id, userId } });
    if (!invoice) {
      throw invoiceNotFound();
    }
    const entries = await this.workLogRepository.find({
      where: { userId, invoiceId: invoice.id },
    });
    return {
      invoice: toInvoiceDto(invoice, entries),
      updatedAt: invoice.updatedAt,
    };
  }

  async createInvoice(userId: string, input: CreateInvoiceRequest): Promise<InvoiceView> {
    const { invoice, entries } = await this.invoiceRepository.manager.transaction((em) =>
      createInvoiceIn(em, userId, input),
    );
    return { invoice: toInvoiceDto(invoice, entries), updatedAt: invoice.updatedAt };
  }

  async updateInvoice(
    userId: string,
    id: string,
    input: UpdateInvoiceRequest,
    expected?: Date,
  ): Promise<InvoiceView> {
    const { invoice, entries } = await this.invoiceRepository.manager.transaction((em) =>
      updateInvoiceIn(em, userId, id, input, expected),
    );
    return { invoice: toInvoiceDto(invoice, entries), updatedAt: invoice.updatedAt };
  }

  async deleteInvoice(userId: string, id: string): Promise<{ id: string }> {
    await this.invoiceRepository.manager.transaction((em) => deleteInvoiceIn(em, userId, id));
    return { id };
  }

  async issueInvoice(userId: string, id: string, expected?: Date): Promise<InvoiceView> {
    return this.invoiceRepository.manager.transaction(async (em) => {
      // Serialize concurrent invoice issues per user so the soft monthly limit reads committed state.
      if (typeof em.query === "function") {
        await em.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`invoice_issue:${userId}`]);
      }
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
        throw invoiceStateConflict("Only draft invoices can be issued.");
      }

      const entries = await workLogRepo.find({ where: { userId, invoiceId: invoice.id } });
      if (entries.length === 0) {
        throw invoiceStateConflict("Cannot issue an invoice with no work log entries.");
      }

      const totals = calculateInvoiceTotals(
        entries.map((entry) => ({
          hoursWorked: Number(entry.hoursWorked),
          amount: Number(entry.amount),
        })),
        invoice.vatRatePct === null ? null : Number(invoice.vatRatePct),
      );

      await this.planService.assertWithinLimit(userId, "invoices_per_month", { manager: em });

      invoice.status = "issued";
      invoice.issuedAt = new Date();
      invoice.subtotal = totals.subtotal;
      invoice.vatRatePct = totals.vatRatePct;
      invoice.vatAmount = totals.vatAmount;
      invoice.total = totals.total;

      const saved = await invoiceRepo.save(invoice);
      return {
        invoice: toInvoiceDto(saved, entries),
        updatedAt: saved.updatedAt,
      };
    });
  }

  async markInvoicePaid(
    userId: string,
    id: string,
    input: MarkInvoicePaidRequest,
    expected?: Date,
  ): Promise<InvoiceView> {
    return this.invoiceRepository.manager.transaction(async (em) => {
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

      if (invoice.status !== "issued") {
        throw invoiceStateConflict("Only issued invoices can be marked as paid.");
      }

      assertPaidDate(input.paidDate, invoice.issueDate);

      invoice.status = "paid";
      invoice.paidDate = input.paidDate;
      // Added to Self Assessment in the same transaction, so a payment is never recorded with
      // its income half added.
      if (input.addToSelfAssessment === true) {
        invoice.taxRecordId = await addInvoiceToSelfAssessment(
          em.getRepository(TaxRecord),
          userId,
          invoice,
        );
      }

      const saved = await invoiceRepo.save(invoice);
      const entries = await workLogRepo.find({ where: { userId, invoiceId: invoice.id } });
      return {
        invoice: toInvoiceDto(saved, entries),
        updatedAt: saved.updatedAt,
      };
    });
  }

  /**
   * Puts a paid invoice back to issued and deletes the Self Assessment record it added, together:
   * on the cash basis income counts only once paid, so neither may stay without the other.
   */
  async markInvoiceUnpaid(userId: string, id: string, expected?: Date): Promise<InvoiceView> {
    return this.changePayment(userId, id, expected, async (em, invoice, record) => {
      if (record) {
        assertStillMatchesInvoice(record);
        if (await taxRecordHasReceipt(em, userId, record.id)) {
          throw invoiceStateConflict(INVOICE_REFUSALS.recordHasReceipt);
        }
        await em.getRepository(TaxRecord).delete({ id: record.id, userId });
      }
      invoice.status = "issued";
      invoice.paidDate = null;
      invoice.taxRecordId = null;
    });
  }

  /** Moves a paid invoice's paid date, and the Self Assessment record it added to the same date. */
  async changeInvoicePaidDate(
    userId: string,
    id: string,
    input: ChangeInvoicePaidDateRequest,
    expected?: Date,
  ): Promise<InvoiceView> {
    return this.changePayment(userId, id, expected, async (em, invoice, record) => {
      assertPaidDate(input.paidDate, invoice.issueDate);
      if (record) {
        assertStillMatchesInvoice(record);
        record.date = input.paidDate;
        await em.getRepository(TaxRecord).save(record);
      }
      invoice.paidDate = input.paidDate;
    });
  }

  /**
   * Runs a change to a paid invoice with its Self Assessment record locked first and the invoice
   * second: deleting a record locks them in that order too (the delete clears the invoice's link),
   * so the two queue instead of deadlocking. The link is read before either lock, so it is checked
   * again under them.
   */
  private async changePayment(
    userId: string,
    id: string,
    expected: Date | undefined,
    change: (em: EntityManager, invoice: Invoice, record: TaxRecord | null) => Promise<void>,
  ): Promise<InvoiceView> {
    return this.invoiceRepository.manager.transaction(async (em) => {
      const invoiceRepo = em.getRepository(Invoice);
      const before = await invoiceRepo.findOne({ where: { id, userId } });
      const record = before?.taxRecordId
        ? await em.getRepository(TaxRecord).findOne({
            where: { id: before.taxRecordId, userId },
            lock: { mode: "pessimistic_write" },
          })
        : null;
      const invoice = await lockInvoiceAt(invoiceRepo, id, userId, expected);
      if (invoice.status !== "paid") {
        throw invoiceStateConflict("Only paid invoices have a payment to change.");
      }
      if (invoice.taxRecordId !== (record?.id ?? null)) {
        throw preconditionFailed();
      }
      await change(em, invoice, record);
      const saved = await invoiceRepo.save(invoice);
      const entries = await em
        .getRepository(WorkLogEntry)
        .find({ where: { userId, invoiceId: invoice.id } });
      return { invoice: toInvoiceDto(saved, entries), updatedAt: saved.updatedAt };
    });
  }

  async voidInvoice(userId: string, id: string, expected?: Date): Promise<InvoiceView> {
    return this.invoiceRepository.manager.transaction(async (em) => {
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

      if (invoice.status !== "draft" && invoice.status !== "issued") {
        throw invoiceStateConflict("Only draft or issued invoices can be voided.");
      }

      const linked = await workLogRepo.find({ where: { userId, invoiceId: invoice.id } });
      const entries = await lockWorkLogEntries(
        workLogRepo,
        userId,
        linked.map((entry) => entry.id),
      );
      for (const entry of entries) {
        entry.invoiceId = null;
        await workLogRepo.save(entry);
      }

      // Kept so the void can be undone: restoring to draft links these entries back.
      invoice.voidedEntryIds = entries.map((entry) => entry.id);
      // The entries can be edited, billed again or deleted from now on, so the invoice keeps its own.
      invoice.voidedLines = [...entries].sort(byDate).map(toVoidedLine);
      invoice.status = "void";
      const saved = await invoiceRepo.save(invoice);
      return {
        invoice: toInvoiceDto(saved, []),
        updatedAt: saved.updatedAt,
      };
    });
  }

  /**
   * Puts an issued or void invoice back to draft, keeping its number. An issued invoice keeps its
   * entries. A void one gets back the entries its void released, under row locks, and only when
   * every one is still there and on no other invoice; otherwise nothing changes. A void made
   * before the released entries were kept has none to give back, so it cannot be restored.
   */
  async restoreInvoiceToDraft(userId: string, id: string, expected?: Date): Promise<InvoiceView> {
    return this.invoiceRepository.manager.transaction(async (em) => {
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

      if (invoice.status === "issued") {
        invoice.status = "draft";
        // Back in draft it is no longer issued: it leaves the monthly count, and issuing it again
        // checks the limit and counts in the month it is issued.
        invoice.issuedAt = null;
        const saved = await invoiceRepo.save(invoice);
        const entries = await workLogRepo.find({ where: { userId, invoiceId: invoice.id } });
        return { invoice: toInvoiceDto(saved, entries), updatedAt: saved.updatedAt };
      }

      if (invoice.status !== "void") {
        throw invoiceStateConflict("Only issued or void invoices can be restored to draft.");
      }

      const ids = invoice.voidedEntryIds ?? [];
      if (ids.length === 0) {
        throw invoiceStateConflict(INVOICE_RESTORE_REFUSALS.nothingKept);
      }
      const entries = await lockWorkLogEntries(workLogRepo, userId, ids);
      if (entries.length !== ids.length) {
        throw invoiceStateConflict(INVOICE_RESTORE_REFUSALS.entryDeleted);
      }
      // An entry already linked back to this invoice (an agent undo of its delete) is not a clash.
      if (entries.some((entry) => entry.invoiceId !== null && entry.invoiceId !== invoice.id)) {
        throw invoiceStateConflict(INVOICE_RESTORE_REFUSALS.entryOnAnotherInvoice);
      }
      for (const entry of entries) {
        entry.invoiceId = invoice.id;
        await workLogRepo.save(entry);
      }

      const totals = calculateInvoiceTotals(
        entries.map((entry) => ({
          hoursWorked: Number(entry.hoursWorked),
          amount: Number(entry.amount),
        })),
        invoice.vatRatePct === null ? null : Number(invoice.vatRatePct),
      );
      invoice.subtotal = totals.subtotal;
      invoice.vatRatePct = totals.vatRatePct;
      invoice.vatAmount = totals.vatAmount;
      invoice.total = totals.total;
      invoice.voidedEntryIds = [];
      invoice.voidedLines = null;
      invoice.status = "draft";
      invoice.issuedAt = null;
      const saved = await invoiceRepo.save(invoice);
      return { invoice: toInvoiceDto(saved, entries), updatedAt: saved.updatedAt };
    });
  }

  async syncInvoiceToTax(userId: string, id: string, expected?: Date): Promise<InvoiceView> {
    return this.invoiceRepository.manager.transaction(async (em) => {
      const workLogRepo = em.getRepository(WorkLogEntry);
      const invoiceRepo = em.getRepository(Invoice);
      const taxRecordRepo = em.getRepository(TaxRecord);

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

      if (invoice.status !== "paid") {
        throw invoiceStateConflict("Only paid invoices can be synced to Self Assessment.");
      }

      const entries = await workLogRepo.find({ where: { userId, invoiceId: invoice.id } });

      if (invoice.taxRecordId) {
        const existingTaxRecord = await taxRecordRepo.findOne({
          where: { id: invoice.taxRecordId, userId },
        });
        if (existingTaxRecord) {
          return {
            invoice: toInvoiceDto(invoice, entries),
            updatedAt: invoice.updatedAt,
          };
        }
      }

      invoice.taxRecordId = await addInvoiceToSelfAssessment(taxRecordRepo, userId, invoice);
      const saved = await invoiceRepo.save(invoice);
      return {
        invoice: toInvoiceDto(saved, entries),
        updatedAt: saved.updatedAt,
      };
    });
  }
}

/** Adds a paid invoice's subtotal to Self Assessment as one-off self-employed income; the record's id. */
async function addInvoiceToSelfAssessment(
  taxRecordRepo: Repository<TaxRecord>,
  userId: string,
  invoice: Invoice,
): Promise<string> {
  const created = await taxRecordRepo.save(
    taxRecordRepo.create({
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

export { INVOICE_RESTORE_REFUSALS };
