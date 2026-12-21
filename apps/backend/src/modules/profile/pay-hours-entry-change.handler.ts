import {
  CreatePayHoursChangeRequest,
  etagFor,
  IsoDate,
  IsoDateTime,
  isValidPayHoursStretch,
  UpdatePayHoursChangeRequest,
  Uuid,
} from "@flump/api-contract";
import { getUkCalendarDate } from "@flump/finance-engine";
import type { EntityManager } from "typeorm";
import { z } from "zod";
import { insertRowsIn } from "../../changes/batch-writes";
import { ChangeBatchFallback, ChangeBatchRefusal } from "../../changes/change-handler";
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
import { PayHoursEntry } from "../../entities/pay-hours-entry.entity";
import { UserProfile } from "../../entities/user-profile.entity";
import {
  createManyPayHoursIn,
  createPayHoursIn,
  deletePayHoursIn,
  removeAddedPayHoursIn,
  restorePayHoursIn,
  updatePayHoursIn,
} from "./pay-hours-writes";
import type { PayPutBack, ProfileMove } from "./pay-hours-writes";

/**
 * The hours log for hourly pay (the Income page's weekly or monthly hours): one stretch of days
 * with the hours worked in it. Every write goes through pay-hours-writes.ts, so a stretch saved
 * from a change set keeps the form's rules (ended by today, no day shared with another stretch),
 * and saves the profile's logged average and, for hourly pay, the salary it sets.
 *
 * Order: after every other kind (commitOrder 2), so a profile edit in the same set (hourly pay, a
 * new rate) is saved before the hours work the salary out from it. Each write saves the profile
 * again and reports it (MovedRecord) where the change-set contract lets it (edits, deletes and
 * every undo), so the undo of a profile edit of the same set is claimed at the version the hours'
 * undo left. A salary the hours move clears a typed take-home figure, as the form's save does; the
 * undo puts that figure back when the salary comes back to what it was (`putBack`).
 */

type Add = z.infer<typeof CreatePayHoursChangeRequest>;
type Edit = z.infer<typeof UpdatePayHoursChangeRequest>;

const PutBack = z
  .strictObject({
    annualSalary: z.number().finite().nullable(),
    monthlyTakeHome: z.number().finite().nullable(),
  })
  .nullable();

/** A deleted stretch, re-parsed before it is put back. */
export const PayHoursSnapshot = z.strictObject({
  id: Uuid,
  periodStart: IsoDate,
  periodEnd: IsoDate,
  hours: z.number().finite().nonnegative(),
  createdAt: IsoDateTime,
  putBack: PutBack,
});
export type PayHoursSnapshot = z.infer<typeof PayHoursSnapshot>;

/** An edit's undo: the stretch as it was, and the profile's pay before the edit. */
const PayHoursEditSnapshot = z.strictObject({
  periodStart: IsoDate,
  periodEnd: IsoDate,
  hours: z.number().finite().nonnegative(),
  putBack: PutBack,
});

/** An add's undo data: the profile's pay before the add. */
const PayHoursAddUndo = z.object({ putBack: PutBack }).nullable();

const FIELD_FORMATS: ReadonlyArray<[keyof Add, ReviewField["format"]]> = [
  ["periodStart", "date"],
  ["periodEnd", "date"],
  ["hours", "number"],
];

const toPrior = (row: PayHoursEntry): JsonObject => ({
  periodStart: row.periodStart,
  periodEnd: row.periodEnd,
  hours: Number(row.hours),
});

const putBackJson = (putBack: PayPutBack | null): JsonObject | null =>
  putBack ? { annualSalary: putBack.annualSalary, monthlyTakeHome: putBack.monthlyTakeHome } : null;

/** The profile as a record the write saved again, when its version moved. */
function profileMoved(userId: string, move: ProfileMove): Array<MovedRecord> {
  return move.before.getTime() === move.after.getTime()
    ? []
    : [{ kind: "profile_finance", id: userId, from: move.before, to: move.after }];
}

const reviewValue = (value: JsonValue | undefined): ReviewValue =>
  typeof value === "string" || typeof value === "number" || value === null ? value : null;

/** A stretch from staged values; null when one of its values is missing. */
function stretchOf(
  source: JsonObject,
): { periodStart: string; periodEnd: string; hours: number } | null {
  const { periodStart, periodEnd, hours } = source;
  return typeof periodStart === "string" &&
    typeof periodEnd === "string" &&
    typeof hours === "number"
    ? { periodStart, periodEnd, hours }
    : null;
}

/** The stretch an add or an edit would save: an edit's fields over its staged prior. */
const stagedStretch = (change: StagedChange) => {
  const base: JsonObject = change.action === "edit" && change.prior ? change.prior : {};
  return stretchOf({ ...base, ...change.fields });
};

/** What checkSet reads of the change set: each add's or edit's stretch, at its place. */
interface StretchMemo {
  stretches: Array<{ at: number; periodStart: string; periodEnd: string }>;
}

const setMemos = new WeakMap<ChangeCall, SetMemo<StretchMemo>>();

const sharesADay = (
  a: { periodStart: string; periodEnd: string },
  b: { periodStart: string; periodEnd: string },
) => a.periodStart <= b.periodEnd && a.periodEnd >= b.periodStart;

/** What the checks read of the saved rows, once per call (ChangeScope.call). */
interface SavedReads {
  /** Both reads are made on first use. */
  hasProfile(): Promise<boolean>;
  stretches(): Promise<Array<{ id: string; periodStart: string; periodEnd: string }>>;
}

const savedReads = new WeakMap<ChangeCall, SavedReads>();

/**
 * The user's profile (hours are logged once pay is saved) and saved stretches, read once per call
 * and tested in memory, so a set of many stretches costs two queries, not two a row. Nothing is
 * written between the checks of one call. Without a scope each read is made fresh.
 */
function readSaved(em: EntityManager, userId: string, scope?: ChangeScope): SavedReads {
  const held = scope ? savedReads.get(scope.call) : undefined;
  if (held) {
    return held;
  }
  let profile: ReturnType<SavedReads["hasProfile"]> | undefined;
  let stretches: ReturnType<SavedReads["stretches"]> | undefined;
  const reads: SavedReads = {
    hasProfile: () => (profile ??= em.getRepository(UserProfile).exists({ where: { userId } })),
    stretches: () =>
      (stretches ??= em
        .getRepository(PayHoursEntry)
        .find({ where: { userId }, select: { id: true, periodStart: true, periodEnd: true } })),
  };
  if (scope) {
    savedReads.set(scope.call, reads);
  }
  return reads;
}

/** The rules of the write that read other rows, for a whole stretch (a 409 reads as locked). */
async function stretchRefusal(
  reads: SavedReads,
  stretch: { periodStart: string; periodEnd: string },
  exceptId?: string,
): Promise<FieldsRefusal | null> {
  const saved = await reads.stretches();
  return saved.some((row) => row.id !== exceptId && sharesADay(row, stretch))
    ? { code: "locked" }
    : null;
}

export const payHoursEntryHandler: ChangeHandler<Add, Edit, PayHoursSnapshot> = {
  kind: "pay_hours_entry",
  shortIdKind: "hrs",
  commitOrder: 2,
  actions: ["add", "edit", "delete"],
  addSchema: CreatePayHoursChangeRequest,
  editSchema: UpdatePayHoursChangeRequest,
  snapshotSchema: PayHoursSnapshot,

  async listIds(em, userId) {
    return em.getRepository(PayHoursEntry).find({ where: { userId }, select: { id: true } });
  },

  async loadForStage(em, userId, targetId) {
    const row = await em.getRepository(PayHoursEntry).findOne({ where: { id: targetId, userId } });
    return row ? { etag: etagFor(row.updatedAt), prior: toPrior(row) } : null;
  },

  async checkFields(em, userId, change, scope) {
    // The form's rules: hours are logged once pay is saved, for days already worked, and no day
    // is logged twice.
    const reads = readSaved(em, userId, scope);
    if (!(await reads.hasProfile())) {
      return {};
    }
    const today = getUkCalendarDate(new Date());
    if (change.action === "add") {
      if (change.fields.periodEnd > today) {
        return { field: "periodEnd" };
      }
      return stretchRefusal(reads, change.fields);
    }
    const merged = { ...stretchOf(change.prior), ...change.fields };
    const whole = stretchOf(merged);
    const first = Object.keys(change.fields)[0];
    if (!whole || !isValidPayHoursStretch(whole)) {
      return first === undefined ? {} : { field: first };
    }
    if (whole.periodEnd > today) {
      return { field: "periodEnd" };
    }
    return stretchRefusal(reads, whole, change.targetId);
  },

  async recheck(em, userId, change, scope) {
    // A stretch logged since staging can take one of its days.
    const stretch = stagedStretch(change);
    if (stretch === null) {
      return null;
    }
    return stretchRefusal(
      readSaved(em, userId, scope),
      stretch,
      change.action === "edit" ? change.targetId : undefined,
    );
  },

  async checkSet(_em, _userId, change, scope: ChangeScope) {
    // Two stretches of the set sharing a day: the form saves one at a time, so the later waits.
    if (change.action === "delete") {
      return null;
    }
    const { memo, at } = memoOverSet<StretchMemo>(
      setMemos,
      scope,
      change,
      () => ({ stretches: [] }),
      (held, row, place) => {
        const stretch =
          row.kind === "pay_hours_entry" && row.action !== "delete" ? stagedStretch(row) : null;
        if (stretch) {
          held.stretches.push({ at: place, ...stretch });
        }
      },
    );
    const stretch = stagedStretch(change);
    if (stretch === null) {
      return null;
    }
    return memo.stretches.some((other) => other.at < at && sharesADay(other, stretch))
      ? { code: "locked" }
      : null;
  },

  async findDuplicate(em, userId, fields) {
    return em.getRepository(PayHoursEntry).exists({
      where: {
        userId,
        periodStart: fields.periodStart,
        periodEnd: fields.periodEnd,
        hours: fields.hours,
      },
    });
  },

  async applyAdd(em, userId, fields) {
    const saved = await createPayHoursIn(em, userId, fields, new Date());
    return {
      id: saved.id,
      updatedAt: saved.updatedAt,
      undo: { putBack: putBackJson(saved.profile.putBack) },
    };
  },

  async applyAdds(em, userId, adds, context) {
    // One INSERT and one recompute of the average, not one a stretch.
    const { rows, profile } = await createManyPayHoursIn(
      em,
      userId,
      adds.map((add) => add.fields),
      context.now,
      (at, error) => new ChangeBatchRefusal(at, error),
      (values) => insertRowsIn(em, PayHoursEntry, values),
    );
    const undo = { putBack: putBackJson(profile.putBack) };
    return rows.map((row) => ({ id: row.id, updatedAt: row.updatedAt, undo }));
  },

  async undoAdd(em, userId, id, raw, expected) {
    const putBack = PayHoursAddUndo.safeParse(raw).data?.putBack ?? null;
    const { profile } = await deletePayHoursIn(em, userId, id, { expected, putBack });
    return { moved: profileMoved(userId, profile) };
  },

  revertsInBatch: ["add"],

  async revertBatch(em, userId, entries) {
    if (entries.some(({ entry }) => entry.action !== "add")) {
      throw new ChangeBatchFallback("An hours log batch undo takes adds only");
    }
    // The pay before the earliest add (the last entry: an undo runs last change first).
    const earliest = entries.at(-1)?.entry.snapshot ?? null;
    const putBack = PayHoursAddUndo.safeParse(earliest).data?.putBack ?? null;
    const removable = entries.flatMap(({ entry, written }) =>
      written ? [{ id: entry.targetId, written }] : [],
    );
    const { removed, profile } = await removeAddedPayHoursIn(em, userId, removable, putBack);
    const moved = profileMoved(userId, profile);
    let at = 0;
    return entries.map(({ written }, place) => ({
      outcome: written && removed[at++] ? ("removed" as const) : ("kept" as const),
      moved: place === 0 ? moved : [],
    }));
  },

  async applyEdit(em, userId, id, fields, expected) {
    const saved = await updatePayHoursIn(em, userId, id, fields, { expected, now: new Date() });
    return {
      updatedAt: saved.updatedAt,
      moved: profileMoved(userId, saved.profile),
      undo: { putBack: putBackJson(saved.profile.putBack), ...saved.prior },
    };
  },

  editSnapshot(prior, _edited, applied) {
    // The whole stretch as it was just before the write, and the pay it left.
    const source = applied ?? prior;
    return {
      periodStart: source.periodStart ?? prior.periodStart ?? null,
      periodEnd: source.periodEnd ?? prior.periodEnd ?? null,
      hours: source.hours ?? prior.hours ?? null,
      putBack: applied?.putBack ?? null,
    };
  },

  async undoEdit(em, userId, id, raw, expected) {
    const { putBack, ...fields } = PayHoursEditSnapshot.parse(raw);
    const saved = await updatePayHoursIn(em, userId, id, fields, {
      expected,
      now: new Date(),
      putBack,
    });
    return { updatedAt: saved.updatedAt, moved: profileMoved(userId, saved.profile) };
  },

  async applyDelete(em, userId, id, expected) {
    const { entry, profile } = await deletePayHoursIn(em, userId, id, { expected });
    return {
      snapshot: PayHoursSnapshot.parse({
        id: entry.id,
        periodStart: entry.periodStart,
        periodEnd: entry.periodEnd,
        hours: Number(entry.hours),
        createdAt: entry.createdAt.toISOString(),
        putBack: putBackJson(profile.putBack),
      }),
      moved: profileMoved(userId, profile),
    };
  },

  async restore(em, userId, raw) {
    const restored = await restorePayHoursIn(em, userId, PayHoursSnapshot.parse(raw));
    return restored.outcome === "kept"
      ? "kept"
      : { outcome: "restored", moved: profileMoved(userId, restored.profile) };
  },

  project(change, current) {
    const before = current ?? change.prior ?? {};
    const fields = change.fields ?? {};
    const rows: Array<ReviewField> =
      change.action === "delete"
        ? FIELD_FORMATS.map(([name, format]) => ({
            name,
            before: reviewValue(before[name] ?? null),
            after: null,
            format,
          }))
        : FIELD_FORMATS.flatMap(([name, format]) =>
            name in fields
              ? [
                  {
                    name,
                    before: change.action === "add" ? null : reviewValue(before[name] ?? null),
                    after: reviewValue(fields[name] ?? null),
                    format,
                  },
                ]
              : [],
          );
    return { title: "Logged hours", fields: rows };
  },
};
