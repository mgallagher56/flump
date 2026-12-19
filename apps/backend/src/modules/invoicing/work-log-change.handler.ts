import {
  CreateWorkLogEntryRequest,
  etagFor,
  IsoDate,
  IsoDateTime,
  UpdateWorkLogEntryRequest,
  Uuid,
  WorkLogIncomeSource,
} from "@flump/api-contract";
import { calculateWorkLogAmount } from "@flump/finance-engine/invoicing";
import { In } from "typeorm";
import type { EntityManager } from "typeorm";
import { z } from "zod";
import { matchedPlaces, revertAddsInBatch } from "../../changes/batch-writes";
import { ChangeBatchFallback } from "../../changes/change-handler";
import type { ChangeHandler, ReviewField, ReviewValue } from "../../changes/change-handler";
import type { JsonObject, JsonValue, StagedChange } from "../../entities/import-batch.entity";
import { Invoice } from "../../entities/invoice.entity";
import { WorkLogEntry } from "../../entities/work-log-entry.entity";
import {
  createWorkLogIn,
  createWorkLogsIn,
  deleteAddedWorkLogsIn,
  deleteWorkLogIn,
  isWorkLogLocked,
  undoWorkLogEditIn,
  updateWorkLogIn,
} from "./work-log-writes";

/** A deleted work log entry, re-parsed before it is put back. */
export const WorkLogSnapshot = z.strictObject({
  id: Uuid,
  date: IsoDate,
  description: z.string().min(1).max(500),
  hoursWorked: z.number().finite().min(0),
  hourlyRate: z.number().finite().min(0),
  amount: z.number().finite().min(0),
  clientName: z.string().max(200).nullable(),
  incomeSource: WorkLogIncomeSource,
  invoiceId: Uuid.nullable(),
  notes: z.string().nullable(),
  createdAt: IsoDateTime,
});
export type WorkLogSnapshot = z.infer<typeof WorkLogSnapshot>;

/**
 * An edit's undo data: the prior values of the edited fields and the amount stored before the
 * edit (every edit recalculates the amount, so the undo puts the stored one back as it was).
 */
const WorkLogEditSnapshot = UpdateWorkLogEntryRequest.extend({
  amount: z.number().finite().min(0),
});

type Add = z.infer<typeof CreateWorkLogEntryRequest>;
type Edit = z.infer<typeof UpdateWorkLogEntryRequest>;

/** The fields the review page shows, in its order, with how each is formatted. */
const FIELD_FORMATS: ReadonlyArray<[string, ReviewField["format"]]> = [
  ["date", "date"],
  ["description", "text"],
  ["hoursWorked", "number"],
  ["hourlyRate", "money"],
  ["clientName", "text"],
  ["incomeSource", "text"],
  ["notes", "text"],
];

const toSnapshot = (row: WorkLogEntry): WorkLogSnapshot => ({
  id: row.id,
  date: row.date,
  description: row.description,
  hoursWorked: Number(row.hoursWorked),
  hourlyRate: Number(row.hourlyRate),
  amount: Number(row.amount),
  clientName: row.clientName,
  incomeSource: row.incomeSource,
  invoiceId: row.invoiceId,
  notes: row.notes,
  createdAt: row.createdAt.toISOString(),
});

/** The entry's reviewable fields: what an edit can change, plus the amount derived from them. */
const toPrior = (row: WorkLogEntry): JsonObject => ({
  date: row.date,
  description: row.description,
  hoursWorked: Number(row.hoursWorked),
  hourlyRate: Number(row.hourlyRate),
  amount: Number(row.amount),
  clientName: row.clientName,
  incomeSource: row.incomeSource,
  notes: row.notes,
});

/** A value as the review page shows it: a list or an object never appears on a work log entry. */
const reviewValue = (value: JsonValue | undefined): ReviewValue =>
  typeof value === "string" ||
  typeof value === "number" ||
  typeof value === "boolean" ||
  value === null
    ? value
    : null;

const numberOr = (value: JsonValue | undefined, fallback: JsonValue | undefined): number => {
  if (typeof value === "number") {
    return value;
  }
  return typeof fallback === "number" ? fallback : 0;
};

function projectFields(change: StagedChange, current: JsonObject | null): Array<ReviewField> {
  const fields = change.fields ?? {};
  const before = current ?? change.prior ?? {};
  if (change.action === "delete") {
    return [
      ...FIELD_FORMATS.map(([name, format]) => ({
        name,
        before: reviewValue(before[name] ?? null),
        after: null,
        format,
      })),
      { name: "amount", before: reviewValue(before.amount ?? null), after: null, format: "money" },
    ];
  }
  const out: Array<ReviewField> = [];
  for (const [name, format] of FIELD_FORMATS) {
    if (!(name in fields)) {
      continue;
    }
    out.push({
      name,
      before: change.action === "add" ? null : reviewValue(before[name] ?? null),
      after: reviewValue(fields[name] ?? null),
      format,
    });
  }
  if (change.action === "add" || "hoursWorked" in fields || "hourlyRate" in fields) {
    // The amount the form would store: hours x rate, rounded half-up to the penny.
    const after = calculateWorkLogAmount(
      numberOr(fields.hoursWorked, before.hoursWorked),
      numberOr(fields.hourlyRate, before.hourlyRate),
    );
    out.push({
      name: "amount",
      before: change.action === "add" ? null : reviewValue(before.amount ?? null),
      after,
      format: "money",
    });
  }
  return out;
}

const trimmedText = (value: JsonValue | undefined) =>
  typeof value === "string" ? value.trim() : null;

/** A work log entry's values as a staged edit would leave them. */
export interface StagedWorkLogValues {
  date: string | null;
  description: string | null;
  hoursWorked: number;
  amount: number;
}

/**
 * The values a staged work log edit leaves on its entry, as the write would store them (the
 * amount worked out again from the hours and rate when either is edited, as the form does), or
 * null for a change that is not a work log edit. A draft invoice's review totals read these for an
 * entry the same change set edits, since the commit saves work log changes before invoices.
 */
export function stagedWorkLogValues(change: StagedChange): StagedWorkLogValues | null {
  if (change.kind !== "work_log" || change.action !== "edit" || !change.targetId) {
    return null;
  }
  const fields = change.fields ?? {};
  const prior = change.prior ?? {};
  const hoursWorked = numberOr(fields.hoursWorked, prior.hoursWorked);
  const amount =
    "hoursWorked" in fields || "hourlyRate" in fields
      ? calculateWorkLogAmount(hoursWorked, numberOr(fields.hourlyRate, prior.hourlyRate))
      : numberOr(prior.amount, 0);
  return {
    date: trimmedText(fields.date ?? prior.date),
    description: trimmedText(fields.description ?? prior.description),
    hoursWorked,
    amount,
  };
}

export const workLogHandler: ChangeHandler<Add, Edit, WorkLogSnapshot> = {
  kind: "work_log",
  shortIdKind: "wl",
  actions: ["add", "edit", "delete"],
  addSchema: CreateWorkLogEntryRequest,
  editSchema: UpdateWorkLogEntryRequest,
  snapshotSchema: WorkLogSnapshot,

  async listIds(em, userId) {
    return em.getRepository(WorkLogEntry).find({ where: { userId }, select: { id: true } });
  },

  async loadForStage(em, userId, targetId) {
    const row = await em.getRepository(WorkLogEntry).findOne({ where: { id: targetId, userId } });
    if (!row) {
      return null;
    }
    const locked = await isWorkLogLocked(em, userId, row);
    return {
      etag: etagFor(row.updatedAt),
      prior: toPrior(row),
      ...(locked && { blocked: "locked" as const }),
    };
  },

  async findDuplicate(em: EntityManager, userId: string, fields: Add) {
    const count = await em
      .getRepository(WorkLogEntry)
      .createQueryBuilder("w")
      .where('"w"."user_id" = :userId', { userId })
      .andWhere('"w"."date" = :date', { date: fields.date })
      .andWhere('"w"."hours_worked" = :hours', { hours: fields.hoursWorked })
      .andWhere('"w"."hourly_rate" = :rate', { rate: fields.hourlyRate })
      .andWhere('btrim("w"."description") = :description', {
        description: fields.description.trim(),
      })
      .getCount();
    return count > 0;
  },

  async findDuplicates(em, userId, adds) {
    // findDuplicate for every add in one read: the adds' places that match an entry.
    if (adds.length === 0) {
      return [];
    }
    const found: Array<{ n: string }> = await em.query(
      `SELECT DISTINCT "i"."n"
         FROM unnest($2::date[], $3::numeric[], $4::numeric[], $5::text[])
              WITH ORDINALITY AS "i"("date", "hours", "rate", "description", "n")
         JOIN "work_log_entries" "w"
           ON "w"."user_id" = $1 AND "w"."date" = "i"."date" AND "w"."hours_worked" = "i"."hours"
          AND "w"."hourly_rate" = "i"."rate" AND btrim("w"."description") = "i"."description"`,
      [
        userId,
        adds.map((add) => add.date),
        adds.map((add) => add.hoursWorked),
        adds.map((add) => add.hourlyRate),
        adds.map((add) => add.description.trim()),
      ],
    );
    return matchedPlaces(adds.length, found);
  },

  async applyAdd(em, userId, fields) {
    const saved = await createWorkLogIn(em, userId, fields);
    return { id: saved.id, updatedAt: saved.updatedAt };
  },

  async applyAdds(em, userId, adds) {
    // One INSERT a thousand entries rather than one an entry: a change set can hold 5,000.
    return createWorkLogsIn(
      em,
      userId,
      adds.map((add) => add.fields),
    );
  },

  // Only adds undo in a batch (deleteAddedWorkLogsIn); edits and deletes one at a time.
  revertsInBatch: ["add"],

  async revertBatch(em, userId, entries) {
    return revertAddsInBatch(
      entries,
      (adds) => deleteAddedWorkLogsIn(em, userId, adds),
      () => new ChangeBatchFallback("A work log batch undo takes adds only"),
    );
  },

  async applyEdit(em, userId, id, fields, expected) {
    const saved = await updateWorkLogIn(em, userId, id, fields, expected);
    return { updatedAt: saved.updatedAt };
  },

  editSnapshot(prior, edited) {
    const snapshot: JsonObject = {};
    for (const key of Object.keys(edited)) {
      snapshot[key] = prior[key] ?? null;
    }
    snapshot.amount = prior.amount ?? null;
    return snapshot;
  },

  async undoEdit(em, userId, id, raw, expected) {
    const { amount, ...fields } = WorkLogEditSnapshot.parse(raw);
    const saved = await undoWorkLogEditIn(em, userId, id, fields, amount, expected);
    return { updatedAt: saved.updatedAt };
  },

  async applyDelete(em, userId, id, expected) {
    const deleted = await deleteWorkLogIn(em, userId, id, expected);
    return { snapshot: toSnapshot(deleted) };
  },

  async settleUndo(em, userId, entry) {
    // Defensive: a new or edited draft in the same commit links the entry after this edit and
    // saves it again, but versions do not move within one transaction (now() is fixed for it), so
    // that save writes the same updated_at as the edit. Were the version at the end of the commit
    // ever another, the undo would keep the edit as changed since; nothing outside the commit can
    // write the entry while it runs (the per-user lock), so the version at its end is the one the
    // undo checks. A delete has no version to settle.
    if (entry.action === "delete") {
      return entry;
    }
    const row = await em
      .getRepository(WorkLogEntry)
      .findOne({ where: { id: entry.targetId, userId }, select: { id: true, updatedAt: true } });
    if (!row || etagFor(row.updatedAt) === entry.writtenEtag) {
      return entry;
    }
    return { ...entry, writtenEtag: etagFor(row.updatedAt) };
  },

  async settleUndos(em, userId, entries) {
    // settleUndo for every entry in one read: the versions of the added and edited entries.
    const ids = entries.flatMap((entry) => (entry.action === "delete" ? [] : [entry.targetId]));
    const rows =
      ids.length === 0
        ? []
        : await em.getRepository(WorkLogEntry).find({
            where: { id: In(ids), userId },
            select: { id: true, updatedAt: true },
          });
    const versions = new Map(rows.map((row) => [row.id, etagFor(row.updatedAt)]));
    return entries.map((entry) => {
      const version =
        entry.action === "delete" ? undefined : versions.get(entry.targetId.toLowerCase());
      return version === undefined || version === entry.writtenEtag
        ? entry
        : { ...entry, writtenEtag: version };
    });
  },

  async restore(em, userId, raw) {
    const snapshot = WorkLogSnapshot.parse(raw);
    const repo = em.getRepository(WorkLogEntry);
    // Any row with this id, the user's or not: an id in use again is never overwritten.
    if (await repo.exists({ where: { id: snapshot.id } })) {
      return "kept";
    }
    // The invoice link was ON DELETE SET NULL. An entry can be deleted only while its invoice is
    // void or absent, so the link comes back only to the user's own invoice that is still void:
    // never onto a live invoice, whose totals it would change.
    const invoiceId =
      snapshot.invoiceId !== null &&
      (await em
        .getRepository(Invoice)
        .exists({ where: { id: snapshot.invoiceId, userId, status: "void" } }))
        ? snapshot.invoiceId
        : null;
    await repo.insert({
      id: snapshot.id,
      userId,
      date: snapshot.date,
      description: snapshot.description,
      hoursWorked: snapshot.hoursWorked,
      hourlyRate: snapshot.hourlyRate,
      amount: snapshot.amount,
      clientName: snapshot.clientName,
      incomeSource: snapshot.incomeSource,
      invoiceId,
      notes: snapshot.notes,
      createdAt: new Date(snapshot.createdAt),
    });
    return "restored";
  },

  project(change, current) {
    const fields = change.fields ?? {};
    const live = current ?? change.prior ?? {};
    const title = change.action === "add" ? fields.description : live.description;
    return {
      title: typeof title === "string" ? title.trim() : "",
      fields: projectFields(change, current),
    };
  },
};
