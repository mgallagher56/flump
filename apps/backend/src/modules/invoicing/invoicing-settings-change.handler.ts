import {
  AgentUpdateInvoicingSettingsRequest,
  etagFor,
  INVOICING_BUSINESS_DETAIL_FIELDS,
  parseEtag,
  UpdateInvoicingSettingsRequest,
} from "@flump/api-contract";
import { ConflictException } from "@nestjs/common";
import type { EntityManager } from "typeorm";
import { z } from "zod";
import { ABSENT_VERSION } from "../../changes/change-handler";
import type { ChangeHandler, ReviewField, ReviewValue } from "../../changes/change-handler";
import { preconditionFailed } from "../../contract/etag";
import type { JsonObject, JsonValue, StagedChange } from "../../entities/import-batch.entity";
import { InvoicingSettings } from "../../entities/invoicing-settings.entity";
import {
  DEFAULT_INVOICE_PREFIX,
  DEFAULT_NEXT_SEQUENCE,
  DEFAULT_PAYMENT_TERMS_DAYS,
  settingsWouldRepeatNumber,
  updateSettingsIn,
} from "./invoice-writes";

/**
 * The user's invoicing settings: one per user, edit only, with no target id (staging keys it on
 * the user). Before the user has saved any settings there is no row; its version is then
 * ABSENT_VERSION, and the commit creates the row only while there is still none.
 */

type Edit = z.infer<typeof UpdateInvoicingSettingsRequest>;

/** A business detail as stored: raw text, never through the form's rules, so an older value still undoes exactly. */
const StoredText = z.string().nullable().optional();

/** The values an edit wrote, as toPrior reads them back from the row, by field. */
const WrittenValues = z
  .strictObject({
    defaultHourlyRate: z.number().nullable(),
    businessName: z.string().nullable(),
    businessEmail: z.string().nullable(),
    businessAddress: z.string().nullable(),
    vatNumber: z.string().nullable(),
    invoicePrefix: z.string(),
    nextInvoiceSequence: z.number(),
    defaultPaymentTermsDays: z.number(),
  })
  .partial();
type WrittenValues = z.infer<typeof WrittenValues>;

/**
 * An edit's undo data: the prior values of the edited fields (the business details as stored, the
 * rest through the form's own schema); `written`, the values the edit wrote, which the undo compares
 * field by field (an entry saved before undo by value has none); and, when new drafts in the same
 * commit took numbers after the edit, the next number they left and the prefix they took it under
 * (see settleUndo). `editedSequence` is the next number the edit itself wrote: editSnapshot keeps
 * it for settleUndo, which takes it out again.
 */
const SettingsUndoSnapshot = UpdateInvoicingSettingsRequest.extend({
  businessName: StoredText,
  businessEmail: StoredText,
  businessAddress: StoredText,
  vatNumber: StoredText,
  written: WrittenValues.optional(),
  sequenceFloor: z.number().int().min(1).optional(),
  floorPrefix: z.string().min(1).max(20).optional(),
  editedSequence: z.number().int().min(1).optional(),
});
type SettingsPrior = Omit<
  z.infer<typeof SettingsUndoSnapshot>,
  "written" | "sequenceFloor" | "floorPrefix" | "editedSequence"
>;

/** The numbering: an undo puts the prefix and the next number back together, or neither. */
const NUMBERING_FIELDS: ReadonlySet<string> = new Set(["invoicePrefix", "nextInvoiceSequence"]);

/** The lowest next number an undo may put back under a prefix: numbers below it were handed out. */
interface SequenceFloor {
  sequence: number;
  prefix: string;
}

/** The form's fields, in its order, with how each is formatted. */
const FIELD_FORMATS: ReadonlyArray<[keyof Edit & string, ReviewField["format"]]> = [
  ["defaultHourlyRate", "money"],
  ["businessName", "text"],
  ["businessEmail", "text"],
  ["businessAddress", "text"],
  ["vatNumber", "text"],
  ["invoicePrefix", "text"],
  ["nextInvoiceSequence", "number"],
  ["defaultPaymentTermsDays", "number"],
];

/** Settings never have a delete, so no snapshot is ever taken; this refuses anything. */
const NoSnapshot = z.never();

/**
 * The settings as staging reads them for review and undo: every field of the form. The business
 * name, email, address and VAT number are the user's own free text. A staged edit keeps one in its
 * prior values (blanked at commit and expiry) and its undo data (30 days) only when it changes it
 * (unreadFields), and only the review page shows them. No MCP output carries them.
 */
const toPrior = (row: InvoicingSettings | null): JsonObject => ({
  defaultHourlyRate: row?.defaultHourlyRate == null ? null : Number(row.defaultHourlyRate),
  businessName: row?.businessName ?? null,
  businessEmail: row?.businessEmail ?? null,
  businessAddress: row?.businessAddress ?? null,
  vatNumber: row?.vatNumber ?? null,
  invoicePrefix: row?.invoicePrefix ?? DEFAULT_INVOICE_PREFIX,
  nextInvoiceSequence: row ? Number(row.nextInvoiceSequence) : DEFAULT_NEXT_SEQUENCE,
  defaultPaymentTermsDays: row ? Number(row.defaultPaymentTermsDays) : DEFAULT_PAYMENT_TERMS_DAYS,
});

const reviewValue = (value: JsonValue | undefined): ReviewValue =>
  typeof value === "string" ||
  typeof value === "number" ||
  typeof value === "boolean" ||
  value === null
    ? value
    : null;

const numberingRefusal = () =>
  new ConflictException({
    code: "conflict",
    message: "These invoice number settings would give a number an invoice already has.",
  });

/** The field a numbering refusal names: the sequence when it was sent, else the prefix. */
const numberingField = (fields: Edit): "nextInvoiceSequence" | "invoicePrefix" =>
  fields.nextInvoiceSequence !== undefined ? "nextInvoiceSequence" : "invoicePrefix";

/**
 * True when the prefix and next number after these fields would one day hand out a number an
 * invoice of the user already has. The form lets the user lower the next number; an agent may not
 * set numbering that would make a later invoice fail to save (UQ_invoices_user_number).
 */
async function wouldRepeat(
  em: EntityManager,
  userId: string,
  current: InvoicingSettings | null,
  fields: Edit,
): Promise<boolean> {
  if (fields.invoicePrefix === undefined && fields.nextInvoiceSequence === undefined) {
    return false;
  }
  const prior = toPrior(current);
  const prefix = fields.invoicePrefix?.trim() ?? String(prior.invoicePrefix);
  const next = fields.nextInvoiceSequence ?? Number(prior.nextInvoiceSequence);
  return settingsWouldRepeatNumber(em, userId, prefix, next);
}

/**
 * The fields with the floor applied: an undo never puts the next number back below one a draft of
 * the same commit took under the prefix the settings will have. That draft's number is never
 * handed out again, even once the undo has removed the draft.
 */
function withFloor<T extends { invoicePrefix?: string; nextInvoiceSequence?: number }>(
  requested: T,
  current: InvoicingSettings | null,
  floor?: SequenceFloor,
): T {
  const prefixAfter =
    requested.invoicePrefix?.trim() ?? current?.invoicePrefix ?? DEFAULT_INVOICE_PREFIX;
  return floor &&
    requested.nextInvoiceSequence !== undefined &&
    prefixAfter === floor.prefix &&
    requested.nextInvoiceSequence < floor.sequence
    ? { ...requested, nextInvoiceSequence: floor.sequence }
    : requested;
}

/** The settings row, locked: invoice creation locks it too, so no number is taken meanwhile. */
const lockedRow = (em: EntityManager, userId: string) =>
  em
    .getRepository(InvoicingSettings)
    .findOne({ where: { userId }, lock: { mode: "pessimistic_write" } });

/**
 * Writes the fields at `expected` only, with the numbering rule. The settings row is locked first,
 * so no invoice can take a number between the check and the write. ABSENT_VERSION writes only
 * while the user still has no settings row.
 */
async function writeAt(
  em: EntityManager,
  userId: string,
  requested: Edit,
  expected: Date,
  floor?: SequenceFloor,
): Promise<InvoicingSettings> {
  const current = await lockedRow(em, userId);
  const absent = expected.getTime() === ABSENT_VERSION.getTime();
  if (absent && current) {
    throw preconditionFailed();
  }
  const fields = withFloor(requested, current, floor);
  if (await wouldRepeat(em, userId, current, fields)) {
    throw numberingRefusal();
  }
  return updateSettingsIn(em, userId, fields, absent ? undefined : expected);
}

/**
 * An edit's undo, field by field (security review M1): a field goes back to its prior value while
 * it still holds the value the edit wrote, whatever else has saved the row since (a new invoice
 * moves the settings on to take its number). A field the user has changed since keeps their value.
 * The prefix and next number go back together or not at all, with the floor and the numbering
 * rule (409 keeps them). The business details go back as stored, never through the form's rules.
 * Nothing left to put back: 412, so the undo keeps the settings as they are.
 */
async function undoByValue(
  em: EntityManager,
  userId: string,
  prior: SettingsPrior,
  written: WrittenValues,
  floor?: SequenceFloor,
): Promise<InvoicingSettings> {
  const row = await lockedRow(em, userId);
  if (!row) {
    throw preconditionFailed();
  }
  const now = toPrior(row);
  const wrote = new Map(Object.entries(written));
  const edited = [...wrote.keys()].filter((name) => Object.hasOwn(prior, name));
  const unchanged = (name: string) => now[name] === wrote.get(name);
  const numberingKept = edited.some((name) => NUMBERING_FIELDS.has(name) && !unchanged(name));
  const back = new Set(
    edited.filter((name) => unchanged(name) && !(numberingKept && NUMBERING_FIELDS.has(name))),
  );
  if (back.size === 0) {
    throw preconditionFailed();
  }
  const numbering = withFloor(
    {
      ...(back.has("invoicePrefix") && { invoicePrefix: prior.invoicePrefix }),
      ...(back.has("nextInvoiceSequence") && { nextInvoiceSequence: prior.nextInvoiceSequence }),
    },
    row,
    floor,
  );
  if (await wouldRepeat(em, userId, row, numbering)) {
    throw numberingRefusal();
  }
  if (numbering.invoicePrefix !== undefined) {
    row.invoicePrefix = numbering.invoicePrefix.trim();
  }
  if (numbering.nextInvoiceSequence !== undefined) {
    row.nextInvoiceSequence = numbering.nextInvoiceSequence;
  }
  if (back.has("defaultHourlyRate") && prior.defaultHourlyRate !== undefined) {
    row.defaultHourlyRate = prior.defaultHourlyRate;
  }
  if (back.has("defaultPaymentTermsDays") && prior.defaultPaymentTermsDays !== undefined) {
    row.defaultPaymentTermsDays = prior.defaultPaymentTermsDays;
  }
  for (const name of INVOICING_BUSINESS_DETAIL_FIELDS) {
    if (back.has(name)) {
      row[name] = prior[name] ?? null;
    }
  }
  const repo = em.getRepository(InvoicingSettings);
  await repo.save(row);
  return repo.findOneOrFail({ where: { userId } });
}

export const invoicingSettingsHandler: ChangeHandler<never, Edit, never> = {
  kind: "invoicing_settings",
  shortIdKind: null,
  singleton: true,
  // First in a commit: a draft invoice added in the same change set takes its number from the
  // settings as edited, and saving it moves them on after the edit, not before it.
  commitOrder: -1,
  // An edit of the business name, email, address or VAT number changes what every invoice prints,
  // issued ones included: the row starts unticked and is saved only with the user's confirmation
  // of a warning (owner decision, 11 December 2026).
  confirmFields: { fields: INVOICING_BUSINESS_DETAIL_FIELDS, confirm: "business_details" },
  // No MCP tool returns the business details, so staging never answers no_change to a guess, and
  // a staged edit keeps them in its prior values only when it changes them.
  unreadFields: INVOICING_BUSINESS_DETAIL_FIELDS,
  actions: ["edit"],
  addSchema: null,
  // The form's own schema and rules, the business details included (owner decision, 11 Dec).
  editSchema: AgentUpdateInvoicingSettingsRequest,
  snapshotSchema: NoSnapshot,

  async listIds() {
    return [];
  },

  async loadForStage(em, userId, targetId) {
    // Keyed on the user, never on an id from the agent.
    if (targetId !== userId) {
      return null;
    }
    const row = await em.getRepository(InvoicingSettings).findOne({ where: { userId } });
    return {
      etag: etagFor(row ? row.updatedAt : ABSENT_VERSION),
      prior: toPrior(row),
    };
  },

  async checkFields(em, userId, change) {
    if (change.action !== "edit") {
      return null;
    }
    const current = await em.getRepository(InvoicingSettings).findOne({ where: { userId } });
    if (await wouldRepeat(em, userId, current, change.fields)) {
      return { field: numberingField(change.fields), code: "locked" };
    }
    return null;
  },

  async findDuplicate() {
    return false;
  },

  async applyAdd() {
    throw new Error("Invoicing settings have no add");
  },

  async applyEdit(em, userId, _id, fields, expected) {
    const saved = await writeAt(em, userId, fields, expected);
    // The values the edit wrote, as stored (text trimmed, empty text as null): the undo compares
    // each field with them.
    const stored = toPrior(saved);
    const written: JsonObject = {};
    for (const key of Object.keys(fields)) {
      written[key] = stored[key] ?? null;
    }
    return { updatedAt: saved.updatedAt, undo: { written } };
  },

  editSnapshot(prior, edited, applied) {
    const snapshot: JsonObject = {};
    for (const key of Object.keys(edited)) {
      snapshot[key] = prior[key] ?? null;
    }
    if (applied?.written !== undefined) {
      snapshot.written = applied.written;
    }
    if (edited.nextInvoiceSequence !== undefined) {
      snapshot.editedSequence = edited.nextInvoiceSequence;
    }
    return snapshot;
  },

  async settleUndo(em, userId, entry) {
    // A new draft in the same commit saves the settings again after this edit and moves the next
    // number on past the one it took. The undo must never put the next number back below that
    // number, even once it has removed the draft (a removed draft's number is never handed out
    // again), so the floor is the next number at the end of the commit, under its prefix. It
    // applies only when a draft moved the number on, read from the next number the edit wrote:
    // the version does not tell, because now() is fixed within the commit's transaction, so the
    // draft's save writes the same updated_at as the edit.
    const row = await em.getRepository(InvoicingSettings).findOne({ where: { userId } });
    // Prior values saved before the form's limits (payment terms over 365 days, a prefix over 20
    // characters) do not parse. Such an undo is refused by undoEdit's parse anyway (kept), so the
    // entry stays as it is rather than failing the whole commit here.
    const parsed = SettingsUndoSnapshot.safeParse(entry.snapshot);
    if (!row || !parsed.success) {
      return entry;
    }
    const { editedSequence, written: wrote, ...snapshot } = parsed.data;
    const movedOn =
      editedSequence !== undefined && Number(row.nextInvoiceSequence) !== editedSequence;
    // The commit's own drafts moved the next number on: the undo compares with the number they
    // left, not the one the edit wrote, so it still puts the numbering back (with the floor).
    const compared =
      wrote && movedOn ? { ...wrote, nextInvoiceSequence: Number(row.nextInvoiceSequence) } : wrote;
    // Defensive: nothing outside the commit can write the row while it runs (the per-user lock),
    // and versions do not move within one transaction, so the version at its end is the one the
    // edit wrote. Were it ever not, the undo checks the end-of-commit version.
    const written = parseEtag(entry.writtenEtag ?? "");
    const writtenEtag =
      written && row.updatedAt.getTime() !== written.getTime()
        ? etagFor(row.updatedAt)
        : entry.writtenEtag;
    return {
      ...entry,
      writtenEtag,
      snapshot: {
        ...snapshot,
        ...(compared && { written: compared }),
        // Only an edited next number is put back, so only then does the floor apply.
        ...(movedOn && {
          sequenceFloor: Number(row.nextInvoiceSequence),
          floorPrefix: row.invoicePrefix,
        }),
      },
    };
  },

  async undoEdit(em, userId, _id, raw, expected) {
    // The prior values with the same numbering rule: settings put back never hand out a number an
    // invoice has taken since (409: kept as they are now), nor one a draft of the same commit took.
    const { sequenceFloor, floorPrefix, written, ...fields } = SettingsUndoSnapshot.parse(raw);
    const floor =
      sequenceFloor !== undefined && floorPrefix !== undefined
        ? { sequence: sequenceFloor, prefix: floorPrefix }
        : undefined;
    if (written !== undefined) {
      const saved = await undoByValue(em, userId, fields, written, floor);
      return { updatedAt: saved.updatedAt };
    }
    // An undo entry saved before undo by value: the whole edit goes back only at the version the
    // commit left, as it was undone then.
    const saved = await writeAt(em, userId, fields, expected, floor);
    return { updatedAt: saved.updatedAt };
  },

  async applyDelete() {
    throw new Error("Invoicing settings have no delete");
  },

  async restore() {
    return "kept";
  },

  project(change: StagedChange, current: JsonObject | null) {
    const fields = change.fields ?? {};
    const before = current ?? change.prior ?? {};
    return {
      title: "Invoicing settings",
      fields: FIELD_FORMATS.flatMap(([name, format]) =>
        name in fields
          ? [
              {
                name,
                before: reviewValue(before[name] ?? null),
                after: reviewValue(fields[name] ?? null),
                format,
              },
            ]
          : [],
      ),
    };
  },
};
