import {
  CreateInvoiceRequest,
  etagFor,
  IsoDate,
  IsoDateTime,
  plainLine,
  ProposedInvoice,
  ProposedInvoiceEdit,
  UpdateInvoiceRequest,
  Uuid,
} from "@flump/api-contract";
import { getUkCalendarDate } from "@flump/finance-engine";
import {
  calculateInvoiceTotals,
  checkPaidDate,
  invoiceNumberKey,
  isInvoiceNumberTaken,
  isSequenceInvoiceNumber,
} from "@flump/finance-engine/invoicing";
import { In } from "typeorm";
import type { EntityManager } from "typeorm";
import { z } from "zod";
import { newChangeScope } from "../../changes/change-handler";
import type {
  ChangeCall,
  ChangeHandler,
  ChangeScope,
  FieldsRefusal,
  MovedRecord,
  ReviewField,
  ReviewValue,
} from "../../changes/change-handler";
import { memoOverSet } from "../../changes/set-memo";
import type { SetMemo } from "../../changes/set-memo";
import type { JsonObject, JsonValue, StagedChange } from "../../entities/import-batch.entity";
import { Invoice } from "../../entities/invoice.entity";
import { InvoicingSettings } from "../../entities/invoicing-settings.entity";
import { WorkLogEntry } from "../../entities/work-log-entry.entity";
import {
  addInvoiceToSelfAssessment,
  createInvoiceIn,
  DEFAULT_INVOICE_PREFIX,
  DEFAULT_PAYMENT_TERMS_DAYS,
  defaultDueDate,
  deleteInvoiceIn,
  issueInvoiceIn,
  lockInvoiceIssuing,
  invoiceStateConflict,
  lockInvoiceNumbering,
  lockWorkLogEntries,
  markInvoicePaidIn,
  syncInvoiceToTaxIn,
  takenInvoiceNumbers,
  undoInvoiceStatusIn,
  updateInvoiceIn,
} from "./invoice-writes";
import type { EntryMove } from "./invoice-writes";
import { stagedWorkLogValues } from "./work-log-change.handler";

/**
 * An agent can propose a new draft, an edit or delete of a draft, and that a saved invoice is issued,
 * marked as paid or added to Self Assessment, which the person confirms in a warning of its own
 * (owner, 24 and 26 December 2026). It can never void or send one. Any other change to an invoice that is
 * not a draft is refused at staging and again at review and commit (`locked`), and the domain write
 * refuses it a third time.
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
type Edit = z.infer<typeof ProposedInvoiceEdit>;

/** The fields an agent may set, in the draft form's order, with how each is formatted. */
const FIELD_FORMATS: ReadonlyArray<[string, ReviewField["format"]]> = [
  ["invoiceNumber", "text"],
  ["clientName", "text"],
  ["clientEmail", "text"],
  ["clientAddress", "text"],
  ["issueDate", "date"],
  ["dueDate", "date"],
  ["vatRatePct", "number"],
  ["notes", "text"],
];

/** The work log entries a draft holds, shown before its totals so a swap of entries is seen. */
const ENTRIES_FIELD = "workLogEntries";

/** The figures the review page shows after the fields: entries and the invoice's totals. */
const TOTAL_FORMATS: ReadonlyArray<[string, ReviewField["format"]]> = [
  ["lineCount", "number"],
  ["subtotal", "money"],
  ["vatAmount", "money"],
  ["total", "money"],
];

type EntryFigures = Pick<WorkLogEntry, "hoursWorked" | "amount">;

const totalsOf = (entries: ReadonlyArray<EntryFigures>, vatRatePct: number | null) =>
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
    paidDate: row.paidDate,
    inSelfAssessment: row.taxRecordId !== null,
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

/** The work log entries a draft write linked or unlinked, as the undo reads them. */
const entryMoves = (moved: ReadonlyArray<EntryMove>): Array<MovedRecord> =>
  moved.map((move) => ({ kind: "work_log", ...move }));

const IdList = z.array(Uuid);
const NullableRate = z.number().nullable();

/** The columns review and the entry checks read from a work log entry. */
const ENTRY_COLUMNS = {
  id: true,
  invoiceId: true,
  hoursWorked: true,
  amount: true,
  date: true,
  description: true,
} as const;

/** What the review and the entry checks read of an entry: a saved one, or one the set adds. */
type NamedEntry = Pick<WorkLogEntry, keyof typeof ENTRY_COLUMNS>;

/** The entries the change set adds that these ids name, as the commit will save them. */
const addedEntries = (
  changes: ReadonlyArray<StagedChange>,
  ids: ReadonlySet<string>,
): Array<NamedEntry> =>
  changes.flatMap((change) => {
    const values = change.newId && ids.has(change.newId) ? stagedWorkLogValues(change) : null;
    return values && change.newId
      ? [
          {
            id: change.newId,
            invoiceId: null,
            hoursWorked: values.hoursWorked,
            amount: values.amount,
            date: values.date ?? "",
            description: values.description ?? "",
          },
        ]
      : [];
  });

/** The user's own entries with these ids (any other id is left out). */
async function ownEntries(
  em: EntityManager,
  userId: string,
  ids: ReadonlyArray<string>,
): Promise<Array<NamedEntry>> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) {
    return [];
  }
  return em.getRepository(WorkLogEntry).find({
    where: { userId, id: In(unique) },
    select: ENTRY_COLUMNS,
  });
}

/** The work log ids a staged invoice change names: in its fields and in the draft it read. */
function idsNamed(change: StagedChange): Array<string> {
  const named = IdList.safeParse(change.fields?.workLogEntryIds ?? []);
  const held = IdList.safeParse(change.prior?.workLogEntryIds ?? []);
  return [...(named.success ? named.data : []), ...(held.success ? held.data : [])];
}

interface EntryMemo {
  rows: Map<string, NamedEntry>;
  asked: Set<string>;
}

/** Per review or commit (keyed on its scope): the entries read so far, and the terms. */
const entryMemos = new WeakMap<ChangeScope, Promise<EntryMemo>>();
const termsMemos = new WeakMap<ChangeScope, Promise<number>>();

/**
 * The user's own entries with these ids, from one query over every entry the scope's invoice
 * changes name (then one more only for an id that query did not ask for), and the entries the scope
 * adds. Missing ids are left out.
 */
async function scopedEntries(
  em: EntityManager,
  userId: string,
  scope: ChangeScope,
  ids: ReadonlyArray<string>,
): Promise<Array<NamedEntry>> {
  let pending = entryMemos.get(scope);
  if (!pending) {
    const asked = new Set(
      scope.changes.flatMap((change) => (change.kind === "invoice" ? idsNamed(change) : [])),
    );
    pending = ownEntries(em, userId, [...asked]).then((rows) => ({
      rows: new Map(
        [...addedEntries(scope.changes, asked), ...rows].map((row) => [row.id, row] as const),
      ),
      asked,
    }));
    entryMemos.set(scope, pending);
  }
  const memo = await pending;
  const unasked = ids.filter((id) => !memo.asked.has(id));
  if (unasked.length > 0) {
    for (const row of await ownEntries(em, userId, unasked)) {
      memo.rows.set(row.id, row);
    }
    for (const id of unasked) {
      memo.asked.add(id);
    }
  }
  return [...new Set(ids)].flatMap((id) => {
    const row = memo.rows.get(id);
    return row ? [row] : [];
  });
}

/** The user's default payment terms, read once per scope. */
function scopedPaymentTerms(em: EntityManager, userId: string, scope: ChangeScope) {
  let pending = termsMemos.get(scope);
  if (!pending) {
    pending = em
      .getRepository(InvoicingSettings)
      .findOne({ where: { userId }, select: { id: true, defaultPaymentTermsDays: true } })
      .then((row) => (row ? Number(row.defaultPaymentTermsDays) : DEFAULT_PAYMENT_TERMS_DAYS));
    termsMemos.set(scope, pending);
  }
  return pending;
}

const editedMemos = new WeakMap<ChangeScope, ReturnType<typeof readEditedEntries>>();

/** The staged values of each work log edit of the set that can be saved, by the entry's id. */
const readEditedEntries = (scope: ChangeScope) =>
  new Map(
    scope.changes.flatMap((change) => {
      const values =
        change.targetId !== undefined && scope.ready.has(change.ref)
          ? stagedWorkLogValues(change)
          : null;
      return values && change.targetId ? [[change.targetId, values] as const] : [];
    }),
  );

function editedEntries(scope: ChangeScope) {
  const edited = editedMemos.get(scope) ?? readEditedEntries(scope);
  editedMemos.set(scope, edited);
  return edited;
}

interface ReviewEntry {
  date: string;
  description: string;
  hoursWorked: number;
  amount: number;
}

/**
 * The entries as the draft will hold them after the commit: a free entry that a work log edit in
 * the same change set changes shows its edited values (the commit saves work log changes first),
 * only while that edit can be saved (ready). The commit refuses the draft ticked without such an
 * edit (`requires_change`, see `uses`), so the totals shown are the totals saved. An edit that
 * cannot be saved leaves the saved values, as the commit would. An entry on an invoice cannot be
 * edited, so it keeps its saved values.
 */
function afterWorkLogEdits(
  entries: ReadonlyArray<NamedEntry>,
  scope: ChangeScope,
): Array<ReviewEntry> {
  const edited = editedEntries(scope);
  return entries.map((entry) => {
    const values = entry.invoiceId === null ? edited.get(entry.id) : undefined;
    return {
      date: values?.date ?? entry.date,
      description: values?.description ?? entry.description,
      hoursWorked: values?.hoursWorked ?? Number(entry.hoursWorked),
      amount: values?.amount ?? Number(entry.amount),
    };
  });
}

/** How much of an entry's description the review shows. */
const DESCRIPTION_CHARS = 40;

/**
 * The entries as the review's `entries` format takes them: one per line, by date, each the date,
 * a space and the start of the description on one line.
 */
function entryLines(entries: ReadonlyArray<ReviewEntry>): string {
  return entries
    .map((entry) => {
      const text = entry.description.replaceAll(/\s+/g, " ").trim();
      const short =
        text.length > DESCRIPTION_CHARS
          ? `${text.slice(0, DESCRIPTION_CHARS - 1).trimEnd()}…`
          : text;
      return `${entry.date} ${short}`;
    })
    .sort()
    .join("\n");
}

/** The first row of the set to claim each work log entry and each number of its own, by place. */
interface Claims {
  entries: Map<string, number>;
  numbers: Map<string, number>;
}

const claimMemos = new WeakMap<ChangeCall, SetMemo<Claims>>();

const claimsOf = (change: StagedChange, scope: ChangeScope) =>
  memoOverSet<Claims>(
    claimMemos,
    scope,
    change,
    () => ({ entries: new Map(), numbers: new Map() }),
    ({ entries, numbers }, row, at) => {
      if (row.kind !== "invoice" || row.action === "delete") {
        return;
      }
      for (const id of IdList.safeParse(row.fields?.workLogEntryIds).data ?? []) {
        entries.set(id, entries.get(id) ?? at);
      }
      const number = ownNumberOf(row);
      if (number !== null) {
        const key = invoiceNumberKey(number);
        numbers.set(key, numbers.get(key) ?? at);
      }
    },
  );

/**
 * The entry rule of the write, checked against the user's records now and the other invoice changes
 * in scope: every entry must be the user's own, on no other invoice, and named by no invoice change
 * before this one. Null when the ids are not a list (the schema refuses those).
 */
async function entryRefusal(
  em: EntityManager,
  userId: string,
  change: StagedChange,
  scope: ChangeScope,
): Promise<FieldsRefusal | null> {
  const ids = IdList.safeParse(change.fields?.workLogEntryIds);
  if (!ids.success) {
    return null;
  }
  const unique = [...new Set(ids.data)];
  const found = await scopedEntries(em, userId, scope, unique);
  if (found.length !== unique.length) {
    return { field: "workLogEntryIds" };
  }
  const self = change.action === "edit" ? (change.targetId ?? null) : null;
  if (found.some((entry) => entry.invoiceId !== null && entry.invoiceId !== self)) {
    return { field: "workLogEntryIds", code: "entry_linked" };
  }
  const { memo, at } = claimsOf(change, scope);
  const claimedBefore = unique.some((id) => (memo.entries.get(id) ?? at) < at);
  return claimedBefore ? { field: "workLogEntryIds", code: "entry_linked" } : null;
}

interface SavedNumbers {
  rows: Array<{ id: string; number: string }>;
  prefix: string;
}

const numbersMemos = new WeakMap<ChangeCall, Promise<SavedNumbers>>();

/** The user's saved invoice numbers and prefix, read once per staging, review or commit call. */
function savedNumbers(em: EntityManager, userId: string, call: ChangeCall): Promise<SavedNumbers> {
  let pending = numbersMemos.get(call);
  if (!pending) {
    pending = (async () => {
      const rows = await em
        .getRepository(Invoice)
        .find({ where: { userId }, select: { id: true, invoiceNumber: true } });
      const settings = await em
        .getRepository(InvoicingSettings)
        .findOne({ where: { userId }, select: { id: true, invoicePrefix: true } });
      return {
        rows: rows.map((row) => ({ id: row.id, number: row.invoiceNumber })),
        prefix: settings?.invoicePrefix ?? DEFAULT_INVOICE_PREFIX,
      };
    })();
    numbersMemos.set(call, pending);
  }
  return pending;
}

const takenBySaved = (rows: SavedNumbers["rows"], number: string, targetId: string | undefined) =>
  isInvoiceNumberTaken(
    number,
    rows.flatMap((row) => (row.id === targetId ? [] : row.number)),
  );

const ownNumberOf = (change: StagedChange): string | null =>
  change.kind === "invoice" && typeof change.fields?.invoiceNumber === "string"
    ? change.fields.invoiceNumber
    : null;

const NUMBER_TAKEN = { field: "invoiceNumber", code: "number_taken" } as const;

function numberClaimedBefore(change: StagedChange, number: string, scope: ChangeScope): boolean {
  const { memo, at } = claimsOf(change, scope);
  return (memo.numbers.get(invoiceNumberKey(number)) ?? at) < at;
}

/** The entries row of the review: the draft's entries before and after the change. */
function entriesField(change: StagedChange, context: JsonObject): ReviewField {
  return {
    name: ENTRIES_FIELD,
    before: change.action === "add" ? null : reviewValue(context.entriesBefore ?? null),
    after: change.action === "delete" ? null : reviewValue(context.entriesAfter ?? null),
    format: "entries",
  };
}

const StatusSnapshot = z.strictObject({
  status: z.enum(["draft", "issued", "paid"]),
  paidDate: IsoDate.nullable(),
  addedIncome: z.literal(true).optional(),
});

const statusOf = (change: Pick<StagedChange, "fields">) => change.fields?.status;

type StatusFields = { status?: unknown; addToSelfAssessment?: unknown } | undefined;

const addsIncome = (fields: StatusFields): boolean => fields?.addToSelfAssessment !== undefined;

const movesStatus = (fields: StatusFields): boolean =>
  fields?.status !== undefined || addsIncome(fields);

/** Why a proposed issue or payment cannot be saved: the form's rules, on the invoice as it is now. */
async function statusRefusal(
  em: EntityManager,
  userId: string,
  id: string,
  { status, paidDate }: Edit,
  prior: JsonObject,
): Promise<FieldsRefusal | null> {
  if (status === undefined) {
    return prior.status === "paid" ? null : { field: "addToSelfAssessment" };
  }
  if (prior.status === "draft") {
    const held = await em.getRepository(WorkLogEntry).exists({ where: { userId, invoiceId: id } });
    if (!held) {
      return { field: "status" };
    }
  }
  const problem =
    paidDate !== undefined && typeof prior.issueDate === "string"
      ? checkPaidDate(paidDate, prior.issueDate, getUkCalendarDate(new Date()))
      : null;
  return problem ? { field: "paidDate" } : null;
}

const STATUS_FORMATS: ReadonlyArray<[string, ReviewField["format"]]> = [
  ["status", "text"],
  ["paidDate", "date"],
  ["issueDate", "date"],
  ["total", "money"],
];

/** An issue or payment as the review shows it, beside the date and total the invoice has. */
function statusFields(change: StagedChange, before: JsonObject): Array<ReviewField> {
  const after = { ...before, ...change.fields };
  const left = new Set([
    ...(statusOf(change) === undefined ? ["status"] : []),
    ...(after.status === "paid" ? [] : ["paidDate"]),
  ]);
  const rows = STATUS_FORMATS.flatMap(([name, format]) =>
    left.has(name)
      ? []
      : [
          {
            name,
            before: reviewValue(before[name] ?? null),
            after: reviewValue(after[name] ?? null),
            format,
          },
        ],
  );
  const income: ReviewField = {
    name: "addToSelfAssessment",
    before: null,
    after: reviewValue(before.subtotal ?? null),
    format: "money",
  };
  return addsIncome(change.fields) ? [...rows, income] : rows;
}

function projectFields(
  change: StagedChange,
  current: JsonObject | null,
  context: JsonObject | null,
): Array<ReviewField> {
  const fields = change.fields ?? {};
  const before = current ?? change.prior ?? {};
  const after = context ?? {};
  if (movesStatus(change.fields)) {
    return statusFields(change, before);
  }
  if (change.action === "delete") {
    const values = (formats: ReadonlyArray<[string, ReviewField["format"]]>) =>
      formats.map(([name, format]) => ({
        name,
        before: reviewValue(before[name] ?? null),
        after: null,
        format,
      }));
    return [
      ...values(FIELD_FORMATS),
      ...(context ? [entriesField(change, context)] : []),
      ...values(TOTAL_FORMATS),
    ];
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
  const entriesMove = change.action === "add" || "workLogEntryIds" in fields;
  if (entriesMove && context) {
    out.push(entriesField(change, context));
  }
  const totalsMove = entriesMove || "vatRatePct" in fields;
  if (totalsMove && context) {
    for (const [name, format] of TOTAL_FORMATS) {
      if (name === "lineCount" && !entriesMove) {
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
  // After the work log (0): an entry edited in the same change set is saved before a draft takes
  // it (saving a draft moves its entries on, which the edit would then read as a conflict), and a
  // draft's totals are worked out from the edited amounts. Settings (-1) still come first.
  commitOrder: 1,
  idFields: { workLogEntryIds: "work_log" },
  commitsFirst: (change) => ownNumberOf(change) !== null,
  // list_invoices never returns a draft's client email, client address or notes, and hides a number
  // of its own without personal details, so staging never answers no_change to a guess at them, and
  // a staged edit keeps them only when it edits them.
  unreadFields: ["invoiceNumber", "clientEmail", "clientAddress", "notes"],
  actions: ["add", "edit", "delete"],
  addSchema: ProposedInvoice,
  editSchema: ProposedInvoiceEdit,
  snapshotSchema: InvoiceSnapshot,
  confirmFields: {
    fields: ["status", "paidDate", "addToSelfAssessment"],
    confirm: (fields) => (addsIncome(fields) ? "invoice_income" : "invoice_status"),
  },
  planLimit: {
    limit: "invoices_per_month",
    counts: (change) =>
      change.kind === "invoice" &&
      statusOf(change) !== undefined &&
      change.prior?.status === "draft",
    lock: lockInvoiceIssuing,
  },

  async backToDraft(em, userId, entries) {
    const written = new Map(
      entries.flatMap((entry) => {
        const before = StatusSnapshot.safeParse(entry.snapshot);
        return entry.kind === "invoice" && before.data?.status === "draft"
          ? [[entry.targetId, entry.writtenEtag] as const]
          : [];
      }),
    );
    const rows = await em
      .getRepository(Invoice)
      .find({ where: { userId, id: In([...written.keys()]) }, order: { invoiceNumber: "ASC" } });
    return rows.flatMap((row) =>
      etagFor(row.updatedAt) === written.get(row.id) ? [row.invoiceNumber] : [],
    );
  },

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
      // An issued invoice can only be marked as paid, and a paid one only added to Self Assessment,
      // once; a void one never changes.
      ...(row.status === "void" && { blocked: "locked" as const }),
      ...(row.status === "paid" && {
        refusesDelete: "locked" as const,
        locksEdit: (fields: JsonObject) =>
          fields.status !== undefined || !addsIncome(fields) || row.taxRecordId !== null,
      }),
      ...(row.status === "issued" && {
        refusesDelete: "locked" as const,
        locksEdit: (fields: JsonObject) => fields.status !== "paid",
      }),
    };
  },

  async checkSet(_em, _userId, change, scope) {
    const number = ownNumberOf(change);
    return number !== null && numberClaimedBefore(change, number, scope) ? NUMBER_TAKEN : null;
  },

  async checkFields(em, userId, change, scope) {
    if (change.action === "edit" && movesStatus(change.fields)) {
      return statusRefusal(em, userId, change.targetId, change.fields, change.prior);
    }
    const number = change.fields.invoiceNumber;
    if (number !== undefined) {
      const saved = await savedNumbers(em, userId, (scope ?? newChangeScope([])).call);
      // Only a clash of two numbers any AI app can read is refused here. For one the person typed,
      // which can name a client, only the review says it is taken: an app without personal details
      // learns nothing, not even by guessing it in other capitals.
      const readable = saved.rows.filter((row) =>
        isSequenceInvoiceNumber(row.number, saved.prefix),
      );
      const targetId = change.action === "edit" ? change.targetId : undefined;
      if (
        isSequenceInvoiceNumber(number, saved.prefix) &&
        takenBySaved(readable, number, targetId)
      ) {
        return NUMBER_TAKEN;
      }
    }
    const ids = change.fields.workLogEntryIds;
    if (ids === undefined) {
      return null;
    }
    // As the write: every entry must be the user's own and on no other invoice. Read only, so
    // staging takes no lock on the settings row and never moves the invoice number on. Staging
    // refuses an entry another row of the change set names (validateChanges, over idFields).
    const unique = [...new Set(ids)];
    const found = [
      ...addedEntries(scope?.changes ?? [], new Set(unique)),
      ...(await ownEntries(em, userId, unique)),
    ];
    if (found.length !== unique.length) {
      return { field: "workLogEntryIds" };
    }
    const self = change.action === "edit" ? change.targetId : null;
    if (found.some((entry) => entry.invoiceId !== null && entry.invoiceId !== self)) {
      return { field: "workLogEntryIds", code: "entry_linked" };
    }
    return null;
  },

  async recheck(em, userId, change, scope) {
    // An entry deleted, or put on another invoice, or a number taken, since staging: review flags
    // the row and the commit refuses it before writing anything.
    if (change.action === "delete") {
      return null;
    }
    if (movesStatus(change.fields)) {
      const fields = ProposedInvoiceEdit.safeParse(change.fields);
      return fields.success && change.targetId
        ? statusRefusal(em, userId, change.targetId, fields.data, change.prior ?? {})
        : { field: "status" };
    }
    const refused =
      change.fields?.workLogEntryIds === undefined
        ? null
        : await entryRefusal(em, userId, change, scope);
    const number = ownNumberOf(change);
    if (refused || number === null) {
      return refused;
    }
    const saved = await savedNumbers(em, userId, scope.call);
    return takenBySaved(saved.rows, number, change.targetId) ? NUMBER_TAKEN : null;
  },

  uses(change, staged) {
    // The work log adds and edits of the entries this draft names: its review totals use their
    // staged values, so it is saved only with them (an edit that cannot be saved is not used).
    if (change.action === "delete") {
      return [];
    }
    const named = IdList.safeParse(change.fields?.workLogEntryIds ?? change.prior?.workLogEntryIds);
    const ids = new Set(named.success ? named.data : []);
    return staged.flatMap((other) => {
      const entry = other.action === "add" ? other.newId : other.targetId;
      return other.kind === "work_log" &&
        other.action !== "delete" &&
        entry !== undefined &&
        ids.has(entry)
        ? [other.ref]
        : [];
    });
  },

  async findDuplicate(em, userId, fields) {
    // A draft for the same client (ignoring case and spaces) with the same issue date. One with a
    // number of its own is an invoice already sent, so it is compared with invoices of any status.
    const query = em
      .getRepository(Invoice)
      .createQueryBuilder("i")
      .where('"i"."user_id" = :userId', { userId })
      .andWhere('"i"."issue_date" = :issueDate', { issueDate: fields.issueDate })
      .andWhere('lower(btrim("i"."client_name")) = :clientName', {
        clientName: fields.clientName.trim().toLowerCase(),
      });
    if (fields.invoiceNumber === undefined) {
      query.andWhere('"i"."status" = :status', { status: "draft" });
    }
    const count = await query.getCount();
    return count > 0;
  },

  async applyAdd(em, userId, fields) {
    // A new draft without a number of its own takes the next one, as the form's draft does; only
    // the commit moves the sequence on (staging and review only read).
    const { invoice } = await createInvoiceIn(em, userId, fields);
    return { id: invoice.id, updatedAt: invoice.updatedAt };
  },

  async applyEdit(em, userId, id, { status, paidDate, addToSelfAssessment, ...fields }, expected) {
    if (status === undefined && addToSelfAssessment) {
      return { updatedAt: (await syncInvoiceToTaxIn(em, userId, id, expected)).updatedAt };
    }
    if (status !== undefined) {
      const invoice = await em.getRepository(Invoice).findOne({
        where: { id, userId },
        select: { id: true, status: true },
      });
      // A draft marked as paid is issued first, by the same rules, in the same save.
      const issued =
        status === "issued" || invoice?.status === "draft"
          ? (await issueInvoiceIn(em, userId, id, expected)).invoice
          : null;
      const saved =
        paidDate === undefined
          ? issued
          : await markInvoicePaidIn(
              em,
              userId,
              id,
              paidDate,
              issued ? undefined : expected,
              async (paid) => {
                if (addToSelfAssessment) {
                  paid.taxRecordId = await addInvoiceToSelfAssessment(em, userId, paid);
                }
              },
            );
      if (!saved) {
        throw invoiceStateConflict("An invoice is marked as paid with a paid date.");
      }
      return { updatedAt: saved.updatedAt };
    }
    const { invoice } = await updateInvoiceIn(em, userId, id, fields, expected);
    return { updatedAt: invoice.updatedAt };
  },

  editSnapshot(prior, edited) {
    if (movesStatus(edited)) {
      return {
        status: prior.status ?? null,
        paidDate: prior.paidDate ?? null,
        ...(addsIncome(edited) && { addedIncome: true }),
      };
    }
    const snapshot: JsonObject = {};
    for (const key of Object.keys(edited)) {
      snapshot[key] = prior[key] ?? null;
    }
    return snapshot;
  },

  async undoEdit(em, userId, id, raw, expected) {
    const status = StatusSnapshot.safeParse(raw);
    if (status.success) {
      const saved = await undoInvoiceStatusIn(em, userId, id, status.data, expected);
      return { updatedAt: saved.updatedAt };
    }
    // Through the app's own update: the draft-only rule holds, and an entry that has since gone
    // to another invoice or been deleted keeps the draft as it is now (409 or 400: kept).
    const fields = UpdateInvoiceRequest.parse(raw);
    const { invoice, moved } = await updateInvoiceIn(em, userId, id, fields, expected);
    return { updatedAt: invoice.updatedAt, moved: entryMoves(moved) };
  },

  async applyDelete(em, userId, id, expected) {
    const { invoice, entryIds, moved } = await deleteInvoiceIn(em, userId, id, expected);
    return {
      // The entries it unlinked: an undo that removes a new draft then undoes a work log edit of
      // the same commit compares with the version written here (see MovedRecord).
      moved: entryMoves(moved),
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
    // The settings row first, so no new invoice can take the number between this check and the
    // insert, then the entries, in id order.
    await lockInvoiceNumbering(em, userId);
    if (isInvoiceNumberTaken(snapshot.invoiceNumber, await takenInvoiceNumbers(em, userId))) {
      return "kept";
    }
    // The entry links were cleared by the delete. Only the user's own entries that are still on
    // no invoice come back; the draft's totals are worked out from those, as an edit would.
    const workLogRepo = em.getRepository(WorkLogEntry);
    const free = (await lockWorkLogEntries(workLogRepo, userId, snapshot.workLogEntryIds)).filter(
      (entry) => entry.invoiceId === null,
    );
    // A draft holds at least one entry, as the form requires: with every entry gone or on another
    // invoice, an empty £0 draft is not put back.
    if (free.length === 0) {
      return "kept";
    }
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

  async reviewContext(em, userId, change, current, scope): Promise<JsonObject | null> {
    const before = current ?? change.prior ?? {};
    const priorIds = IdList.safeParse(before.workLogEntryIds ?? []);
    const priorRate = NullableRate.safeParse(before.vatRatePct ?? null);
    const heldBefore = async () =>
      priorIds.success
        ? entryLines(
            (await scopedEntries(em, userId, scope, priorIds.data)).map((entry) => ({
              date: entry.date,
              description: entry.description,
              hoursWorked: Number(entry.hoursWorked),
              amount: Number(entry.amount),
            })),
          )
        : null;
    if (change.action === "delete") {
      return { entriesBefore: await heldBefore() };
    }
    if (change.action === "add") {
      const parsed = CreateInvoiceRequest.safeParse(change.fields);
      if (!parsed.success) {
        return null;
      }
      const entries = afterWorkLogEdits(
        await scopedEntries(em, userId, scope, parsed.data.workLogEntryIds),
        scope,
      );
      const totals = totalsOf(entries, parsed.data.vatRatePct ?? null);
      const terms = parsed.data.dueDate ? null : await scopedPaymentTerms(em, userId, scope);
      return {
        dueDate: parsed.data.dueDate ?? defaultDueDate(parsed.data.issueDate, terms ?? 0),
        entriesAfter: entryLines(entries),
        lineCount: entries.length,
        subtotal: totals.subtotal,
        vatAmount: totals.vatAmount,
        total: totals.total,
      };
    }
    const parsed = UpdateInvoiceRequest.safeParse(change.fields);
    if (!parsed.success || !priorIds.success || !priorRate.success) {
      return null;
    }
    const ids = parsed.data.workLogEntryIds ?? priorIds.data;
    const rate = parsed.data.vatRatePct !== undefined ? parsed.data.vatRatePct : priorRate.data;
    const entries = afterWorkLogEdits(await scopedEntries(em, userId, scope, ids), scope);
    const totals = totalsOf(entries, rate);
    return {
      entriesBefore: await heldBefore(),
      entriesAfter: entryLines(entries),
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
      const client = typeof fields.clientName === "string" ? plainLine(fields.clientName) : "";
      const own = ownNumberOf(change);
      return {
        title: own === null ? client : `${own}: ${client}`,
        fields: projectFields(change, current, context ?? null),
      };
    }
    const number = typeof live.invoiceNumber === "string" ? plainLine(live.invoiceNumber) : "";
    const client = typeof live.clientName === "string" ? plainLine(live.clientName) : "";
    return {
      title: number && client ? `${number}: ${client}` : number || client,
      fields: projectFields(change, current, context ?? null),
    };
  },
};
