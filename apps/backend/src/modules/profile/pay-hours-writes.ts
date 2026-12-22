import { isValidPayHoursStretch, PAY_HOURS_LIST_LIMIT, usesUkRules } from "@flump/api-contract";
import type { CreatePayHoursRequest, PayHoursListResponse } from "@flump/api-contract";
import {
  averageLoggedHoursAWeek,
  getUkCalendarDate,
  HOURS_LOG_WINDOW_DAYS,
  salaryFromHourlyAnswers,
} from "@flump/finance-engine";
import { BadRequestException, ConflictException, NotFoundException } from "@nestjs/common";
import { LessThanOrEqual, MoreThanOrEqual, Not } from "typeorm";
import type { EntityManager, FindOptionsWhere } from "typeorm";
import { distinctIds, removableAdds, versionSql } from "../../changes/batch-writes";
import type { AddedRow } from "../../changes/batch-writes";
import { claimVersion, preconditionFailed } from "../../contract/etag";
import { PayHoursEntry } from "../../entities/pay-hours-entry.entity";
import { UserProfile } from "../../entities/user-profile.entity";

/**
 * The hours log's rules and writes. PayHoursService wraps the add and the remove as its routes
 * always ran them; a change-set commit calls the `*In(em)` forms inside its one transaction, so a
 * stretch saved from a change set obeys exactly the rules of the form. Every write locks the
 * profile row first, works the average out again from the newest stretches (finance-engine
 * `averageLoggedHoursAWeek`) and, for hourly pay, saves the salary it sets.
 */

const profileNotFound = () =>
  new NotFoundException({
    code: "not_found",
    message: "Save how you are paid before logging hours.",
  });

const entryNotFound = () =>
  new NotFoundException({ code: "not_found", message: "Logged hours not found." });

const overlapConflict = () =>
  new ConflictException({
    code: "conflict",
    message: "These dates overlap hours you already logged.",
  });

/**
 * Only hours already worked: a stretch still under way (this month on the 18th) or ahead would be
 * averaged over days not yet worked and pull the salary down.
 */
function assertStretchEnded(periodEnd: string, now: Date): void {
  if (periodEnd > getUkCalendarDate(now)) {
    throw new BadRequestException("periodEnd must not be after today (UK)");
  }
}

/** The profile's salary and typed take-home just before a write, which its undo can put back. */
export interface PayPutBack {
  annualSalary: number | null;
  monthlyTakeHome: number | null;
}

/** What a write did to the profile: its version before and after, and what it held before. */
export interface ProfileMove {
  before: Date;
  after: Date;
  putBack: PayPutBack;
}

const numberOrNull = (value: unknown): number | null =>
  value === null || value === undefined ? null : Number(value);

async function lockProfile(em: EntityManager, userId: string): Promise<UserProfile> {
  const profile = await em.getRepository(UserProfile).findOne({
    where: { userId },
    lock: { mode: "pessimistic_write" },
  });
  if (!profile) {
    throw profileNotFound();
  }
  return profile;
}

const toDto = (row: PayHoursEntry) => ({
  id: row.id,
  periodStart: row.periodStart,
  periodEnd: row.periodEnd,
  hours: Number(row.hours),
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
});

export async function listIn(
  em: EntityManager,
  userId: string,
  loggedHoursAWeek: number | null,
): Promise<PayHoursListResponse> {
  const rows = await em.getRepository(PayHoursEntry).find({
    where: { userId },
    order: { periodStart: "DESC" },
    take: PAY_HOURS_LIST_LIMIT,
  });
  return {
    entries: rows.map(toDto),
    loggedHoursAWeek: loggedHoursAWeek === null ? null : Number(loggedHoursAWeek),
  };
}

/** Whether another of the user's stretches (not `exceptId`) shares a day with these dates. */
async function overlapsLogged(
  em: EntityManager,
  userId: string,
  stretch: { periodStart: string; periodEnd: string },
  exceptId?: string,
): Promise<boolean> {
  const where: FindOptionsWhere<PayHoursEntry> = {
    userId,
    periodStart: LessThanOrEqual(stretch.periodEnd),
    periodEnd: MoreThanOrEqual(stretch.periodStart),
  };
  if (exceptId) {
    where.id = Not(exceptId);
  }
  return em.getRepository(PayHoursEntry).exists({ where });
}

/**
 * Works the logged average out again and saves it; for hourly pay also the salary it sets. A
 * salary that moves clears a typed take-home, as a saved salary does in the UK (profile-writes).
 *
 * `putBack` (an undo): when the salary comes back to the one it held before the write being
 * undone, the typed take-home that write cleared comes back too, so the undo leaves the profile
 * as it was.
 */
async function recomputeIn(
  em: EntityManager,
  profile: UserProfile,
  putBack?: PayPutBack | null,
): Promise<PayHoursListResponse> {
  // The window is at most HOURS_LOG_WINDOW_DAYS stretches of one day each, plus the one that
  // crosses the line, so this many newest rows always hold every stretch the average reads.
  const newest = await em.getRepository(PayHoursEntry).find({
    where: { userId: profile.userId },
    order: { periodEnd: "DESC" },
    take: HOURS_LOG_WINDOW_DAYS + 1,
  });
  const logged = averageLoggedHoursAWeek(
    newest.map((row) => ({
      periodStart: row.periodStart,
      periodEnd: row.periodEnd,
      hours: Number(row.hours),
    })),
  );
  profile.loggedHoursAWeek = logged;
  const salary = salaryFromHourlyAnswers({
    payBasis: profile.payBasis,
    hourlyRate: profile.hourlyRate === null ? null : Number(profile.hourlyRate),
    usualHoursAWeek: profile.usualHoursAWeek === null ? null : Number(profile.usualHoursAWeek),
    loggedHoursAWeek: logged,
  });
  if (
    salary !== null &&
    (profile.annualSalary === null || salary !== Number(profile.annualSalary))
  ) {
    profile.annualSalary = salary;
    if (usesUkRules(profile.country)) {
      profile.monthlyTakeHome = null;
    }
  }
  // Outside the UK the write kept the typed take-home, so there is nothing of its to put back.
  if (
    putBack &&
    usesUkRules(profile.country) &&
    putBack.monthlyTakeHome !== null &&
    profile.monthlyTakeHome === null &&
    numberOrNull(profile.annualSalary) === putBack.annualSalary
  ) {
    profile.monthlyTakeHome = putBack.monthlyTakeHome;
  }
  await em.getRepository(UserProfile).save(profile);
  return listIn(em, profile.userId, logged);
}

/** The profile's version as stored now (the save above may or may not have moved it). */
async function profileVersion(em: EntityManager, userId: string, fallback: Date): Promise<Date> {
  const row = await em
    .getRepository(UserProfile)
    .findOne({ where: { userId }, select: { id: true, updatedAt: true } });
  return row?.updatedAt ?? fallback;
}

/** Locks the profile and notes what an undo may need, before a write changes it. */
async function beginWrite(em: EntityManager, userId: string) {
  const profile = await lockProfile(em, userId);
  return {
    profile,
    before: profile.updatedAt,
    putBack: {
      annualSalary: numberOrNull(profile.annualSalary),
      monthlyTakeHome: numberOrNull(profile.monthlyTakeHome),
    },
  };
}

async function finishWrite(
  em: EntityManager,
  started: Awaited<ReturnType<typeof beginWrite>>,
  putBack?: PayPutBack | null,
): Promise<ProfileMove> {
  await recomputeIn(em, started.profile, putBack);
  return {
    before: started.before,
    after: await profileVersion(em, started.profile.userId, started.before),
    putBack: started.putBack,
  };
}

/** Claims an entry's version (412 when stale, 404 when it is gone or another user's). */
async function claimEntry(em: EntityManager, userId: string, id: string, expected?: Date) {
  const repo = em.getRepository(PayHoursEntry);
  if (expected) {
    const claim = await claimVersion(repo, { id, user_id: userId }, expected);
    if (claim === "missing") {
      throw entryNotFound();
    }
    if (claim === "stale") {
      throw preconditionFailed();
    }
  }
  const row = await repo.findOne({ where: { id, userId } });
  if (!row) {
    throw entryNotFound();
  }
  return row;
}

/** Adds a stretch: ended by today (UK), sharing no day with another. */
export async function createPayHoursIn(
  em: EntityManager,
  userId: string,
  body: CreatePayHoursRequest,
  now: Date,
): Promise<{ id: string; updatedAt: Date; profile: ProfileMove }> {
  assertStretchEnded(body.periodEnd, now);
  const started = await beginWrite(em, userId);
  if (await overlapsLogged(em, userId, body)) {
    throw overlapConflict();
  }
  const inserted = await em.getRepository(PayHoursEntry).insert({
    userId,
    periodStart: body.periodStart,
    periodEnd: body.periodEnd,
    hours: body.hours,
  });
  const generated = inserted.generatedMaps[0] ?? {};
  const id = String(generated.id ?? inserted.identifiers[0]?.id ?? "");
  const updatedAt = generated.updatedAt instanceof Date ? generated.updatedAt : now;
  const profile = await finishWrite(em, started);
  return { id, updatedAt, profile };
}

/**
 * Changes a stretch: a field left out keeps its value, and the stretch as saved keeps the add's
 * rules (its days, hours that fit them, ended by today, no day shared with another stretch). With
 * `expected`, the version is claimed first (412 when stale).
 */
export async function updatePayHoursIn(
  em: EntityManager,
  userId: string,
  id: string,
  fields: Partial<CreatePayHoursRequest>,
  options: { expected?: Date; now: Date; putBack?: PayPutBack | null },
): Promise<{ updatedAt: Date; prior: CreatePayHoursRequest; profile: ProfileMove }> {
  const started = await beginWrite(em, userId);
  const row = await claimEntry(em, userId, id, options.expected);
  const prior = {
    periodStart: row.periodStart,
    periodEnd: row.periodEnd,
    hours: Number(row.hours),
  };
  const next = { ...prior, ...fields };
  if (!isValidPayHoursStretch(next)) {
    throw new BadRequestException("These dates and hours are not a stretch the hours log takes");
  }
  assertStretchEnded(next.periodEnd, options.now);
  if (await overlapsLogged(em, userId, next, id)) {
    throw overlapConflict();
  }
  await em
    .getRepository(PayHoursEntry)
    .update(
      { id, userId },
      { periodStart: next.periodStart, periodEnd: next.periodEnd, hours: next.hours },
    );
  const saved = await em.getRepository(PayHoursEntry).findOne({ where: { id, userId } });
  const profile = await finishWrite(em, started, options.putBack);
  return { updatedAt: saved?.updatedAt ?? options.now, prior, profile };
}

/** Removes one of the user's stretches (404 when it is not theirs; 412 at a stale `expected`). */
export async function deletePayHoursIn(
  em: EntityManager,
  userId: string,
  id: string,
  options: { expected?: Date; putBack?: PayPutBack | null } = {},
): Promise<{ entry: PayHoursEntry; profile: ProfileMove }> {
  const started = await beginWrite(em, userId);
  const entry = await claimEntry(em, userId, id, options.expected);
  await em.getRepository(PayHoursEntry).delete({ id, userId });
  const profile = await finishWrite(em, started, options.putBack);
  return { entry, profile };
}

/** A deleted stretch to put back, with its id and creation time. */
export interface PayHoursRestore {
  id: string;
  periodStart: string;
  periodEnd: string;
  hours: number;
  createdAt: string;
  putBack: PayPutBack | null;
}

/**
 * Puts a deleted stretch back with its id and creation time. `kept` when the id exists again, the
 * profile is gone, or a stretch logged since shares one of its days.
 */
export async function restorePayHoursIn(
  em: EntityManager,
  userId: string,
  restore: PayHoursRestore,
): Promise<{ outcome: "restored"; profile: ProfileMove } | { outcome: "kept" }> {
  const profileRow = await em.getRepository(UserProfile).exists({ where: { userId } });
  if (
    !profileRow ||
    (await em.getRepository(PayHoursEntry).exists({ where: { id: restore.id } }))
  ) {
    return { outcome: "kept" };
  }
  const started = await beginWrite(em, userId);
  if (await overlapsLogged(em, userId, restore)) {
    return { outcome: "kept" };
  }
  await em.getRepository(PayHoursEntry).insert({
    id: restore.id,
    userId,
    periodStart: restore.periodStart,
    periodEnd: restore.periodEnd,
    hours: restore.hours,
    createdAt: new Date(restore.createdAt),
  });
  const profile = await finishWrite(em, started, restore.putBack);
  return { outcome: "restored", profile };
}

/**
 * Adds many stretches in one go, for a change-set commit: the rules of createPayHoursIn for each,
 * in order (a stretch that shares a day with a saved one, or with one earlier in the list, is
 * refused with the add's own error), one INSERT and one recompute. `refuse(at, error)` names the
 * first refused add; nothing is saved then.
 */
export async function createManyPayHoursIn(
  em: EntityManager,
  userId: string,
  adds: ReadonlyArray<CreatePayHoursRequest>,
  now: Date,
  refuse: (at: number, error: unknown) => Error,
  insert: (
    rows: ReadonlyArray<Partial<PayHoursEntry>>,
  ) => Promise<Array<{ id: string; updatedAt: Date }>>,
): Promise<{ rows: Array<{ id: string; updatedAt: Date }>; profile: ProfileMove }> {
  for (const [at, add] of adds.entries()) {
    try {
      assertStretchEnded(add.periodEnd, now);
    } catch (error) {
      throw refuse(at, error);
    }
  }
  const started = await beginWrite(em, userId);
  const [first] = adds;
  if (first !== undefined) {
    const from = adds.reduce(
      (min, a) => (a.periodStart < min ? a.periodStart : min),
      first.periodStart,
    );
    const to = adds.reduce((max, a) => (a.periodEnd > max ? a.periodEnd : max), first.periodEnd);
    const saved = await em.getRepository(PayHoursEntry).find({
      where: { userId, periodStart: LessThanOrEqual(to), periodEnd: MoreThanOrEqual(from) },
      select: { id: true, periodStart: true, periodEnd: true },
    });
    const taken: Array<{ periodStart: string; periodEnd: string }> = [...saved];
    for (const [at, add] of adds.entries()) {
      if (taken.some((t) => t.periodStart <= add.periodEnd && t.periodEnd >= add.periodStart)) {
        throw refuse(at, overlapConflict());
      }
      taken.push(add);
    }
  }
  const rows = await insert(
    adds.map((add) => ({
      userId,
      periodStart: add.periodStart,
      periodEnd: add.periodEnd,
      hours: add.hours,
    })),
  );
  const profile = await finishWrite(em, started);
  return { rows, profile };
}

/**
 * Removes the stretches a change-set commit added, for its undo: each still there at the version
 * the add wrote (removableAdds), as the one-entry delete at that version would remove it, then
 * works the average out once. `putBack` as in recomputeIn. Locks the profile, then the stretches,
 * the order of every other write. Returns, in order, whether each was removed.
 */
export async function removeAddedPayHoursIn(
  em: EntityManager,
  userId: string,
  entries: ReadonlyArray<{ id: string; written: Date }>,
  putBack: PayPutBack | null,
): Promise<{ removed: Array<boolean>; profile: ProfileMove }> {
  const started = await beginWrite(em, userId);
  const ids = distinctIds(entries);
  const rows: Array<AddedRow> =
    ids.length === 0
      ? []
      : await em.query(
          `SELECT "h"."id", ${versionSql("h")} AS "version", false AS "locked"
             FROM "pay_hours" "h"
            WHERE "h"."user_id" = $1 AND "h"."id" = ANY($2::uuid[])
            ORDER BY "h"."id"
              FOR UPDATE`,
          [userId, ids],
        );
  const { removed, ids: removable } = removableAdds(entries, rows);
  if (removable.length > 0) {
    await em.query(`DELETE FROM "pay_hours" WHERE "user_id" = $1 AND "id" = ANY($2::uuid[])`, [
      userId,
      removable,
    ]);
  }
  return { removed, profile: await finishWrite(em, started, putBack) };
}
