import {
  CreateInvoiceRequest,
  etagFor,
  IsoDate,
  IsoDateTime,
  UpdateInvoiceRequest,
  Uuid,
} from "@flump/api-contract";
import { calculateInvoiceTotals } from "@flump/finance-engine/invoicing";
import { In } from "typeorm";
import type { EntityManager } from "typeorm";
import { z } from "zod";
import type { ChangeHandler, ReviewField, ReviewValue } from "../../changes/change-handler";
import type { JsonObject, JsonValue, StagedChange } from "../../entities/import-batch.entity";
import { Invoice } from "../../entities/invoice.entity";
import { InvoicingSettings } from "../../entities/invoicing-settings.entity";
import { WorkLogEntry } from "../../entities/work-log-entry.entity";
import {
  createInvoiceIn,
  DEFAULT_INVOICE_PREFIX,
  DEFAULT_NEXT_SEQUENCE,
  DEFAULT_PAYMENT_TERMS_DAYS,
  defaultDueDate,
  deleteInvoiceIn,
  lockWorkLogEntries,
  numberWouldRepeat,
  updateInvoiceIn,
} from "./invoice-writes";

/**
 * Draft invoices only. An agent can propose a new draft, an edit of a draft or the delete of a
 * draft; it can never issue, send, mark paid, void or sync an invoice to Self Assessment (owner,
 * 10 Dec). A change to an invoice that is not a draft is refused at staging and again at review
 * and commit (`locked`), and the domain write refuses it a third time.
 */

/** A deleted draft invoice, re-parsed before it is put back. */
export const InvoiceSnapshot = z.strictObject({
  id: Uuid,
  invoiceNumber: z.string().min(1).max(64),
  clientName: z.string().min(1).max(200),
  clientEmail: z.string().max(254).nullable(),
  clientAddress: z.string().max(500).nullable(),
  issueDate: IsoDate,
  dueDate: IsoDate,
  vatRatePct: z.number().finite().min(0).max(100).nullable(),
  notes: z.string().nullable(),
  /** The entries the draft held; the undo links back those still free and the user's. */
  workLogEntryIds: z.array(Uuid).max(1000),
  createdAt: IsoDateTime,
});
export type InvoiceSnapshot = z.infer<typeof InvoiceSnapshot>;

type Add = z.infer<typeof CreateInvoiceRequest>;
type Edit = z.infer<typeof UpdateInvoiceRequest>;

/** The fields an agent may set, in the draft form's order, with how each is formatted. */
const FIELD_FORMATS: ReadonlyArray<[string, ReviewField["format"]]> = [
  ["clientName", "text"],
  ["clientEmail", "text"],
  ["clientAddress", "text"],
  ["issueDate", "date"],
  ["dueDate", "date"],
  ["vatRatePct", "number"],
  ["notes", "text"],
];

/** The figures the review page shows after the fields: entries and the invoice's totals. */
const TOTAL_FORMATS: ReadonlyArray<[string, ReviewField["format"]]> = [
  ["lineCount", "number"],
  ["subtotal", "money"],
  ["vatAmount", "money"],
  ["total", "money"],
];

const totalsOf = (entries: ReadonlyArray<WorkLogEntry>, vatRatePct: number | null) =>
  calculateInvoiceTotals(
    entries.map((entry) => ({
      hoursWorked: Number(entry.hoursWorked),
      amount: Number(entry.amount),
    })),
    vatRatePct,
  );

/**
 * The draft as the review page shows it (and as an edit's undo restores it): the fields an agent
 * may set, the entries it holds, and its totals as the invoices page shows them (worked out from
 * the entries, or the stored figures when it holds none).
 */
function toPrior(row: Invoice, entries: ReadonlyArray<WorkLogEntry>): JsonObject {
  const vatRatePct = row.vatRatePct === null ? null : Number(row.vatRatePct);
  const live = totalsOf(entries, vatRatePct);
  const stored = entries.length === 0;
  return {
    invoiceNumber: row.invoiceNumber,
    status: row.status,
    clientName: row.clientName,
    clientEmail: row.clientEmail,
    clientAddress: row.clientAddress,
    issueDate: row.issueDate,
    dueDate: row.dueDate,
    vatRatePct,
    notes: row.notes,
    workLogEntryIds: entries.map((entry) => entry.id).sort(),
    lineCount: entries.length,
    subtotal: stored ? Number(row.subtotal) : live.subtotal,
    vatAmount: stored ? Number(row.vatAmount) : live.vatAmount,
    total: stored ? Number(row.total) : live.total,
  };
}

const reviewValue = (value: JsonValue | undefined): ReviewValue =>
  typeof value === "string" ||
  typeof value === "number" ||
  typeof value === "boolean" ||
  value === null
    ? value
    : null;

const IdList = z.array(Uuid);
const NullableRate = z.number().nullable();

/** The user's own entries with these ids (any other id is left out). */
async function ownEntries(
  em: EntityManager,
  userId: string,
  ids: ReadonlyArray<string>,
): Promise<Array<WorkLogEntry>> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) {
    return [];
  }
  return em.getRepository(WorkLogEntry).find({
    where: { userId, id: In(unique) },
    select: { id: true, invoiceId: true, hoursWorked: true, amount: true },
  });
}

function projectFields(
  change: StagedChange,
  current: JsonObject | null,
  context: JsonObject | null,
): Array<ReviewField> {
  const fields = change.fields ?? {};
  const before = current ?? change.prior ?? {};
  const after = context ?? {};
  if (change.action === "delete") {
    return [...FIELD_FORMATS, ...TOTAL_FORMATS].map(([name, format]) => ({
      name,
      before: reviewValue(before[name] ?? null),
      after: null,
      format,
    }));
  }
  const out: Array<ReviewField> = [];
  for (const [name, format] of FIELD_FORMATS) {
    // A new draft's due date is shown even when the agent left it to the payment terms.
    const value = name === "dueDate" && !(name in fields) ? after.dueDate : fields[name];
    if (value === undefined) {
      continue;
    }
    out.push({
      name,
      before: change.action === "add" ? null : reviewValue(before[name] ?? null),
      after: reviewValue(value),
      format,
    });
  }
  const totalsMove =
    change.action === "add" || "workLogEntryIds" in fields || "vatRatePct" in fields;
  if (totalsMove && context) {
    for (const [name, format] of TOTAL_FORMATS) {
      if (name === "lineCount" && change.action === "edit" && !("workLogEntryIds" in fields)) {
        continue;
      }
      out.push({
        name,
        before: change.action === "add" ? null : reviewValue(before[name] ?? null),
        after: reviewValue(after[name] ?? null),
        format,
      });
    }
  }
  return out;
}

export const invoiceHandler: ChangeHandler<Add, Edit, InvoiceSnapshot> = {
  kind: "invoice",
  shortIdKind: "inv",
  idFields: { workLogEntryIds: "work_log" },
  actions: ["add", "edit", "delete"],
  addSchema: CreateInvoiceRequest,
  editSchema: UpdateInvoiceRequest,
  snapshotSchema: InvoiceSnapshot,

  async listIds(em, userId) {
    return em.getRepository(Invoice).find({ where: { userId }, select: { id: true } });
  },

  async loadForStage(em, userId, targetId) {
    const row = await em.getRepository(Invoice).findOne({ where: { id: targetId, userId } });
    if (!row) {
      return null;
    }
    const entries = await em.getRepository(WorkLogEntry).find({
      where: { userId, invoiceId: row.id },
      select: { id: true, invoiceId: true, hoursWorked: true, amount: true },
    });
    return {
      etag: etagFor(row.updatedAt),
      prior: toPrior(row, entries),
      // Draft only: an issued, paid or void invoice is never changed by an agent.
      ...(row.status !== "draft" && { blocked: "locked" as const }),
    };
  },

  async checkFields(em, userId, change) {
    const ids = change.fields.workLogEntryIds;
    if (ids === undefined) {
      return null;
    }
    // As the write: every entry must be the user's own and on no other invoice. Read only, so
    // staging takes no lock on the settings row and never moves the invoice number on.
    const unique = [...new Set(ids)];
    const found = await ownEntries(em, userId, unique);
    if (found.length !== unique.length) {
      return { field: "workLogEntryIds" };
    }
    const self = change.action === "edit" ? change.targetId : null;
    if (found.some((entry) => entry.invoiceId !== null && entry.invoiceId !== self)) {
      return { field: "workLogEntryIds", code: "locked" };
    }
    return null;
  },

  async findDuplicate(em, userId, fields) {
    // A draft for the same client (ignoring case and spaces) with the same issue date.
    const count = await em
      .getRepository(Invoice)
      .createQueryBuilder("i")
      .where('"i"."user_id" = :userId', { userId })
      .andWhere('"i"."status" = :status', { status: "draft" })
      .andWhere('"i"."issue_date" = :issueDate', { issueDate: fields.issueDate })
      .andWhere('lower(btrim("i"."client_name")) = :clientName', {
        clientName: fields.clientName.trim().toLowerCase(),
      })
      .getCount();
    return count > 0;
  },

  async applyAdd(em, userId, fields) {
    // The new draft takes the next invoice number, as the form's draft does; only the commit
    // moves the sequence on (staging and review only read).
    const { invoice } = await createInvoiceIn(em, userId, fields);
    return { id: invoice.id, updatedAt: invoice.updatedAt };
  },

  async applyEdit(em, userId, id, fields, expected) {
    const { invoice } = await updateInvoiceIn(em, userId, id, fields, expected);
    return { updatedAt: invoice.updatedAt };
  },

  editSnapshot(prior, edited) {
    const snapshot: JsonObject = {};
    for (const key of Object.keys(edited)) {
      snapshot[key] = prior[key] ?? null;
    }
    return snapshot;
  },

  async undoEdit(em, userId, id, raw, expected) {
    // Through the app's own update: the draft-only rule holds, and an entry that has since gone
    // to another invoice or been deleted keeps the draft as it is now (409 or 400: kept).
    const fields = UpdateInvoiceRequest.parse(raw);
    const { invoice } = await updateInvoiceIn(em, userId, id, fields, expected);
    return { updatedAt: invoice.updatedAt };
  },

  async applyDelete(em, userId, id, expected) {
    const { invoice, entryIds } = await deleteInvoiceIn(em, userId, id, expected);
    return {
      snapshot: {
        id: invoice.id,
        invoiceNumber: invoice.invoiceNumber,
        clientName: invoice.clientName,
        clientEmail: invoice.clientEmail,
        clientAddress: invoice.clientAddress,
        issueDate: invoice.issueDate,
        dueDate: invoice.dueDate,
        vatRatePct: invoice.vatRatePct === null ? null : Number(invoice.vatRatePct),
        notes: invoice.notes,
        workLogEntryIds: [...entryIds].sort(),
        createdAt: invoice.createdAt.toISOString(),
      },
    };
  },

  async restore(em, userId, raw) {
    const snapshot = InvoiceSnapshot.parse(raw);
    const invoiceRepo = em.getRepository(Invoice);
    // Any row with this id, the user's or not: an id in use again is never overwritten.
    if (await invoiceRepo.exists({ where: { id: snapshot.id } })) {
      return "kept";
    }
    // The settings row first, locked as invoice creation locks it, so no new invoice can take
    // the number between this check and the insert. Then the entries, in id order.
    const settings = await em
      .getRepository(InvoicingSettings)
      .findOne({ where: { userId }, lock: { mode: "pessimistic_write" } });
    // The number comes back only while no invoice of the user has it and the settings will never
    // hand it out again: a restored draft never makes a later invoice's number fail to save.
    const prefix = settings?.invoicePrefix ?? DEFAULT_INVOICE_PREFIX;
    const next = settings ? Number(settings.nextInvoiceSequence) : DEFAULT_NEXT_SEQUENCE;
    if (
      (await invoiceRepo.exists({ where: { userId, invoiceNumber: snapshot.invoiceNumber } })) ||
      numberWouldRepeat(snapshot.invoiceNumber, prefix, next)
    ) {
      return "kept";
    }
    // The entry links were cleared by the delete. Only the user's own entries that are still on
    // no invoice come back; the draft's totals are worked out from those, as an edit would.
    const workLogRepo = em.getRepository(WorkLogEntry);
    const free = (await lockWorkLogEntries(workLogRepo, userId, snapshot.workLogEntryIds)).filter(
      (entry) => entry.invoiceId === null,
    );
    const totals = totalsOf(free, snapshot.vatRatePct);
    await invoiceRepo.insert({
      id: snapshot.id,
      userId,
      invoiceNumber: snapshot.invoiceNumber,
      status: "draft",
      clientName: snapshot.clientName,
      clientEmail: snapshot.clientEmail,
      clientAddress: snapshot.clientAddress,
      issueDate: snapshot.issueDate,
      dueDate: snapshot.dueDate,
      paidDate: null,
      subtotal: totals.subtotal,
      vatRatePct: totals.vatRatePct,
      vatAmount: totals.vatAmount,
      total: totals.total,
      notes: snapshot.notes,
      taxRecordId: null,
      createdAt: new Date(snapshot.createdAt),
    });
    for (const entry of free) {
      entry.invoiceId = snapshot.id;
      await workLogRepo.save(entry);
    }
    return "restored";
  },

  async reviewContext(em, userId, change, current): Promise<JsonObject | null> {
    if (change.action === "add") {
      const parsed = CreateInvoiceRequest.safeParse(change.fields);
      if (!parsed.success) {
        return null;
      }
      const entries = await ownEntries(em, userId, parsed.data.workLogEntryIds);
      const totals = totalsOf(entries, parsed.data.vatRatePct ?? null);
      const settings = await em
        .getRepository(InvoicingSettings)
        .findOne({ where: { userId }, select: { id: true, defaultPaymentTermsDays: true } });
      const terms = settings
        ? Number(settings.defaultPaymentTermsDays)
        : DEFAULT_PAYMENT_TERMS_DAYS;
      return {
        dueDate: parsed.data.dueDate ?? defaultDueDate(parsed.data.issueDate, terms),
        lineCount: entries.length,
        subtotal: totals.subtotal,
        vatAmount: totals.vatAmount,
        total: totals.total,
      };
    }
    const parsed = UpdateInvoiceRequest.safeParse(change.fields);
    const before = current ?? change.prior ?? {};
    const priorIds = IdList.safeParse(before.workLogEntryIds);
    const priorRate = NullableRate.safeParse(before.vatRatePct ?? null);
    if (!parsed.success || !priorIds.success || !priorRate.success) {
      return null;
    }
    const ids = parsed.data.workLogEntryIds ?? priorIds.data;
    const rate = parsed.data.vatRatePct !== undefined ? parsed.data.vatRatePct : priorRate.data;
    const entries = await ownEntries(em, userId, ids);
    const totals = totalsOf(entries, rate);
    return {
      lineCount: entries.length,
      subtotal: totals.subtotal,
      vatAmount: totals.vatAmount,
      total: totals.total,
    };
  },

  project(change, current, context) {
    const fields = change.fields ?? {};
    const live = current ?? change.prior ?? {};
    if (change.action === "add") {
      const client = fields.clientName;
      return {
        title: typeof client === "string" ? client.trim() : "",
        fields: projectFields(change, current, context ?? null),
      };
    }
    const number = typeof live.invoiceNumber === "string" ? live.invoiceNumber : "";
    const client = typeof live.clientName === "string" ? live.clientName.trim() : "";
    return {
      title: number && client ? `${number}: ${client}` : number || client,
      fields: projectFields(change, current, context ?? null),
    };
  },
};
