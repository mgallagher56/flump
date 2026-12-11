import {
  AgentUpdateInvoicingSettingsRequest,
  etagFor,
  parseEtag,
  UpdateInvoicingSettingsRequest,
} from "@flump/api-contract";
import { ConflictException } from "@nestjs/common";
import type { EntityManager } from "typeorm";
import { z } from "zod";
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

/** The version of settings not saved yet: the epoch, which no saved row's updated_at can be. */
export const ABSENT_VERSION = new Date(0);

type Edit = z.infer<typeof UpdateInvoicingSettingsRequest>;

/**
 * An edit's undo data: the prior values of the edited fields (through the form's own schema), and,
 * when new drafts in the same commit took numbers after the edit, the next number they left and
 * the prefix they took it under (see settleUndo).
 */
const SettingsUndoSnapshot = UpdateInvoicingSettingsRequest.extend({
  sequenceFloor: z.number().int().min(1).optional(),
  floorPrefix: z.string().min(1).max(20).optional(),
});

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
 * The settings as staging keeps them for review and undo: only the fields an agent may edit, so the
 * business name, email, address and VAT number are never copied into a staged change set.
 */
const toPrior = (row: InvoicingSettings | null): JsonObject => ({
  defaultHourlyRate: row?.defaultHourlyRate == null ? null : Number(row.defaultHourlyRate),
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
 * Writes the fields at `expected` only, with the numbering rule. The settings row is locked first
 * (invoice creation locks it too), so no invoice can take a number between the check and the
 * write. ABSENT_VERSION writes only while the user still has no settings row.
 */
async function writeAt(
  em: EntityManager,
  userId: string,
  requested: Edit,
  expected: Date,
  floor?: SequenceFloor,
): Promise<InvoicingSettings> {
  const current = await em
    .getRepository(InvoicingSettings)
    .findOne({ where: { userId }, lock: { mode: "pessimistic_write" } });
  const absent = expected.getTime() === ABSENT_VERSION.getTime();
  if (absent && current) {
    throw preconditionFailed();
  }
  // An undo never puts the next number back below one a draft of the same commit took under the
  // prefix the settings will have: that draft's number is never handed out again, even once the
  // undo has removed the draft.
  const prefixAfter =
    requested.invoicePrefix?.trim() ?? current?.invoicePrefix ?? DEFAULT_INVOICE_PREFIX;
  const fields =
    floor &&
    requested.nextInvoiceSequence !== undefined &&
    prefixAfter === floor.prefix &&
    requested.nextInvoiceSequence < floor.sequence
      ? { ...requested, nextInvoiceSequence: floor.sequence }
      : requested;
  if (await wouldRepeat(em, userId, current, fields)) {
    throw numberingRefusal();
  }
  return updateSettingsIn(em, userId, fields, absent ? undefined : expected);
}

export const invoicingSettingsHandler: ChangeHandler<never, Edit, never> = {
  kind: "invoicing_settings",
  shortIdKind: null,
  singleton: true,
  // First in a commit: a draft invoice added in the same change set takes its number from the
  // settings as edited, and saving it moves them on after the edit, not before it.
  commitOrder: -1,
  actions: ["edit"],
  addSchema: null,
  // Agents may not change the business name, email, address or VAT number (owner decision
  // pending, the recommended option). The one schema to swap back to reverse it.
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
    return { updatedAt: saved.updatedAt };
  },

  editSnapshot(prior, edited) {
    const snapshot: JsonObject = {};
    for (const key of Object.keys(edited)) {
      snapshot[key] = prior[key] ?? null;
    }
    return snapshot;
  },

  async settleUndo(em, userId, entry) {
    // A new draft in the same commit saves the settings again after this edit (it moves the next
    // number on), so the version the edit wrote is gone by the end of the commit, and the undo
    // would keep the edit as changed since. Nothing outside the commit can write the row while it
    // runs (the per-user lock), so the version at its end is the one the undo checks.
    const row = await em.getRepository(InvoicingSettings).findOne({ where: { userId } });
    const written = parseEtag(entry.writtenEtag ?? "");
    if (!row || !written || row.updatedAt.getTime() === written.getTime()) {
      return entry;
    }
    // Prior values saved before the form's limits (payment terms over 365 days, a prefix over 20
    // characters) do not parse. Such an undo is refused by undoEdit's parse anyway (kept), so the
    // entry stays as it is rather than failing the whole commit here.
    const parsed = SettingsUndoSnapshot.safeParse(entry.snapshot);
    if (!parsed.success) {
      return entry;
    }
    const snapshot = parsed.data;
    return {
      ...entry,
      writtenEtag: etagFor(row.updatedAt),
      snapshot: {
        ...snapshot,
        // Only an edited next number is put back, so only then does the floor apply.
        ...(snapshot.nextInvoiceSequence !== undefined && {
          sequenceFloor: Number(row.nextInvoiceSequence),
          floorPrefix: row.invoicePrefix,
        }),
      },
    };
  },

  async undoEdit(em, userId, _id, raw, expected) {
    // The prior values, through the form's schema and the same numbering rule: settings put back
    // never hand out a number an invoice has taken since (409: kept as they are now), nor one a
    // draft of the same commit took.
    const { sequenceFloor, floorPrefix, ...fields } = SettingsUndoSnapshot.parse(raw);
    const floor =
      sequenceFloor !== undefined && floorPrefix !== undefined
        ? { sequence: sequenceFloor, prefix: floorPrefix }
        : undefined;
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
