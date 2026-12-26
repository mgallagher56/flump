import { randomUUID } from "node:crypto";
import { PAY_HISTORY_LIMIT, PayHistoryKind } from "@flump/api-contract";
import type {
  CreatePayHistoryRequest,
  PayHistoryListResponse,
  UpdatePayHistoryRequest,
  UpdateProfileRequest,
} from "@flump/api-contract";
import { getUkCalendarDate, hasPayLine, MAX_HOURLY_RATE, samePay } from "@flump/finance-engine";
import { BadRequestException, ConflictException, NotFoundException } from "@nestjs/common";
import { In, IsNull } from "typeorm";
import type { EntityManager } from "typeorm";
import { z } from "zod";
import { assertVersion } from "../../contract/etag";
import { PayHistoryEntry } from "../../entities/pay-history-entry.entity";
import { UserProfile } from "../../entities/user-profile.entity";
import {
  assertPayHistory,
  byStartMonth,
  currentEntry,
  payOf,
  planPayChange,
} from "./pay-history-rules";
import type { Pay, PayEntry } from "./pay-history-rules";

/**
 * The pay history's writes, in the caller's transaction. Every one runs with the profile row
 * locked, so two saves at once queue and each sees the other's rows.
 */

const entryNotFound = () =>
  new NotFoundException({ code: "not_found", message: "Saved pay not found." });

const isCurrentPay = () =>
  new ConflictException({
    code: "conflict",
    message: "This is the pay you have now. Change it in your pay details.",
  });

const cannotPutRight = () =>
  new ConflictException({
    code: "conflict",
    message: "This change of pay can no longer be put right. Change or remove the earlier pay.",
  });

const thisMonth = (now: Date): string => getUkCalendarDate(now).slice(0, 7);

const firstDay = (month: string | null): string | null => (month === null ? null : `${month}-01`);

const toEntry = (row: PayHistoryEntry): PayEntry => ({
  id: row.id,
  startMonth: row.startMonth?.slice(0, 7) ?? null,
  kind: PayHistoryKind.parse(row.kind),
  amount: Number(row.amount),
});

const oldestFirst = (rows: ReadonlyArray<PayHistoryEntry>): Array<PayEntry> =>
  rows.map(toEntry).sort(byStartMonth);

async function rowsOf(em: EntityManager, userId: string): Promise<Array<PayHistoryEntry>> {
  return em.getRepository(PayHistoryEntry).find({ where: { userId } });
}

async function lockedPay(em: EntityManager, userId: string): Promise<Pay | null> {
  const profile = await em.getRepository(UserProfile).findOne({
    where: { userId },
    lock: { mode: "for_no_key_update" },
  });
  if (!profile) {
    throw new NotFoundException({
      code: "not_found",
      message: "Save your pay before adding earlier pay.",
    });
  }
  return payOf(profile);
}

/**
 * The history as it stands, oldest first, with the pay the profile holds now marked. The profile is
 * read with a shared lock, which waits for a save in progress, so the pay and the rows agree.
 */
export async function listPayHistoryIn(
  em: EntityManager,
  userId: string,
): Promise<PayHistoryListResponse> {
  const profile = await em
    .getRepository(UserProfile)
    .findOne({ where: { userId }, lock: { mode: "pessimistic_read" } });
  const rows = await rowsOf(em, userId);
  const written = new Map(rows.map((row) => [row.id, row]));
  const entries = oldestFirst(rows);
  const current = currentEntry(entries, profile ? payOf(profile) : null);
  return {
    entries: entries.flatMap((entry) => {
      const row = written.get(entry.id);
      return row
        ? [
            {
              ...entry,
              current: entry.id === current?.id,
              createdAt: row.createdAt.toISOString(),
              updatedAt: row.updatedAt.toISOString(),
            },
          ]
        : [];
    }),
  };
}

/** Whether the history draws a line on the Income page, read without waiting for a save. */
export async function hasPayLineIn(
  em: EntityManager,
  userId: string,
  profile: Parameters<typeof payOf>[0],
): Promise<boolean> {
  const entries = oldestFirst(await rowsOf(em, userId));
  const current = currentEntry(entries, payOf(profile));
  return hasPayLine(entries.map((entry) => ({ ...entry, current: entry.id === current?.id })));
}

/**
 * What a change of pay did to the history, so an undo can take it back. The oldest rows it dropped
 * to make room at `PAY_HISTORY_LIMIT` are not kept, so those stay gone.
 */
export const PayHistoryUndo = z.strictObject({
  /** The row it added for the new pay. */
  pay: z.uuid().nullable(),
  /** The row it added for the pay held until then. */
  payBefore: z.uuid().nullable(),
  /** The row it changed or removed, as it was. */
  replaced: z
    .strictObject({
      id: z.uuid(),
      startMonth: z.string().nullable(),
      kind: PayHistoryKind,
      amount: z.number(),
    })
    .nullable(),
});
export type PayHistoryUndo = z.infer<typeof PayHistoryUndo>;

/**
 * Set-up is one answer given in steps, so a second figure there puts right the first. "Save and
 * exit" leaves set-up without completing it, and marks its intro seen.
 */
const inSetUp = ({ onboardingCompleted, introsSeen }: UserProfile): boolean =>
  !onboardingCompleted && !(introsSeen ?? []).includes("setup");

/** Keeps the history when a profile save changed what the person is paid. Null when it did not. */
export async function recordPayChangeIn(
  em: EntityManager,
  userId: string,
  change: {
    before: UserProfile;
    after: UserProfile;
    body: Pick<UpdateProfileRequest, "payPaidFrom" | "payCorrection">;
  },
  now: Date = new Date(),
): Promise<PayHistoryUndo | null> {
  const { before, after, body } = change;
  const month = thisMonth(now);
  if (body.payPaidFrom !== undefined && body.payCorrection === true) {
    throw new BadRequestException("Send payPaidFrom or payCorrection, not both");
  }
  if (body.payPaidFrom !== undefined && body.payPaidFrom > month) {
    throw new BadRequestException("payPaidFrom must not be after this month (UK)");
  }
  const paidBefore = payOf(before);
  const paidAfter = payOf(after);
  if (samePay(paidBefore, paidAfter)) {
    return null;
  }
  const entries = oldestFirst(await rowsOf(em, userId));
  const plan = planPayChange({
    entries,
    before: paidBefore,
    after: paidAfter,
    from: { month: body.payPaidFrom ?? month, said: body.payPaidFrom !== undefined },
    correction: body.payCorrection === true || (inSetUp(before) && body.payPaidFrom === undefined),
  });
  const history = em.getRepository(PayHistoryEntry);
  // At the limit the oldest rows make room: a change of pay is never refused for its history.
  const over = entries.length + plan.insert.length - PAY_HISTORY_LIMIT;
  if (plan.insert.length > 0 && over > 0) {
    await history.delete({ id: In(entries.slice(0, over).map(({ id }) => id)), userId });
  }
  if (plan.remove) {
    await history.delete({ id: plan.remove, userId });
  }
  if (plan.update) {
    await history.update({ id: plan.update.id, userId }, plan.update.pay);
  }
  const added = plan.insert.map(({ startMonth, ...pay }) => ({
    ...pay,
    id: randomUUID(),
    userId,
    startMonth: firstDay(startMonth),
  }));
  if (added.length > 0) {
    await history.insert(added);
  }
  const touched = plan.remove ?? plan.update?.id;
  const replaced = entries.find((entry) => entry.id === touched) ?? null;
  if (added.length === 0 && !replaced) {
    return null;
  }
  const idOf = (pay: Pay | null) => added.find((row) => samePay(row, pay))?.id ?? null;
  return { pay: idOf(paidAfter), payBefore: idOf(paidBefore), replaced };
}

interface DatedPay {
  before: Pay | null;
  after: Pay | null;
  month: string;
}

export const datesNoNewPay = (
  { before, after, month }: DatedPay,
  now: Date = new Date(),
): boolean => after === null || samePay(before, after) || month > thisMonth(now);

export async function historyRefusesMonth(
  em: EntityManager,
  userId: string,
  { after, month }: DatedPay,
): Promise<boolean> {
  const newest = oldestFirst(await rowsOf(em, userId)).at(-1);
  return (
    newest !== undefined &&
    (samePay(newest, after) || (newest.startMonth !== null && newest.startMonth > month))
  );
}

/**
 * Takes back what one change of pay did to the history, once the profile holds the pay from before
 * it again. What the person has done to the history since stands: a row they removed stays removed,
 * a month they gave to another row keeps that row, and the pay held before keeps the month they
 * gave it. Where they said the new pay put right the pay before, that pay's row went, so the new
 * row takes the restored pay and keeps its month.
 */
export async function undoPayChangeIn(
  em: EntityManager,
  userId: string,
  { pay, payBefore, replaced }: PayHistoryUndo,
): Promise<void> {
  const history = em.getRepository(PayHistoryEntry);
  const restored = await lockedPay(em, userId);
  const tookBefore = payBefore
    ? (await history.delete({ id: payBefore, userId, startMonth: IsNull() })).affected !== 0
    : false;
  if (pay) {
    const rows = await rowsOf(em, userId);
    const added = rows.find((row) => row.id === pay);
    const rest = oldestFirst(rows.filter((row) => row.id !== pay));
    const edited = added !== undefined && added.updatedAt.getTime() !== added.createdAt.getTime();
    if (edited && !tookBefore && restored && !currentEntry(rest, restored)) {
      await history.update({ id: pay, userId }, restored);
    } else {
      await history.delete({ id: pay, userId });
    }
  }
  if (!replaced) {
    return;
  }
  const { id, startMonth, kind, amount } = replaced;
  const changed = await history.update({ id, userId }, { kind, amount });
  if (changed.affected === 0) {
    await history
      .createQueryBuilder()
      .insert()
      .values({ id, userId, startMonth: firstDay(startMonth), kind, amount })
      .orIgnore()
      .execute();
  }
}

export async function createPayHistoryIn(
  em: EntityManager,
  userId: string,
  body: CreatePayHistoryRequest,
  now: Date,
): Promise<void> {
  const pay = await lockedPay(em, userId);
  const entries = oldestFirst(await rowsOf(em, userId));
  if (entries.length >= PAY_HISTORY_LIMIT) {
    throw new BadRequestException(`At most ${PAY_HISTORY_LIMIT} changes of pay are kept`);
  }
  const history = em.getRepository(PayHistoryEntry);
  const added: PayEntry = { ...body, id: "" };
  const current = currentEntry(entries, pay);
  // Pay saved before there was a history has no row until it changes. Its month is added first, so
  // that earlier pay has a row to come before.
  if (pay && !current && !samePay(added, pay)) {
    throw new ConflictException({
      code: "conflict",
      message: "Add the month your pay now began first.",
    });
  }
  // The row with no month is the pay held before the first change, whenever that was. Until it has
  // one, nobody can say whether other earlier pay came before or after it.
  if (entries.some((entry) => entry.startMonth === null && entry.id !== current?.id)) {
    throw new ConflictException({
      code: "conflict",
      message: "Add the month your earlier pay began first.",
    });
  }
  assertPayHistory(
    [...entries, added],
    current?.id ?? (pay === null ? null : added.id),
    thisMonth(now),
  );
  await history.insert({ ...body, userId, startMonth: firstDay(body.startMonth) });
}

/**
 * The pay held now put right the pay before it, which was never paid: that row goes and this one
 * takes its month. Where that leaves the same pay twice in a row, the two are one. Refused once
 * the row has been changed since it was added, as the row before may then be pay of its own.
 */
async function joinToPayBefore(
  em: EntityManager,
  userId: string,
  { entries, row }: { entries: ReadonlyArray<PayEntry>; row: PayHistoryEntry },
): Promise<void> {
  const mistake = entries.at(-2);
  if (!mistake || row.updatedAt.getTime() !== row.createdAt.getTime()) {
    throw cannotPutRight();
  }
  const history = em.getRepository(PayHistoryEntry);
  await history.delete({ id: mistake.id, userId });
  if (samePay(entries.at(-3) ?? null, toEntry(row))) {
    await history.delete({ id: row.id, userId });
    return;
  }
  await history.update({ id: row.id, userId }, { startMonth: firstDay(mistake.startMonth) });
}

export async function updatePayHistoryIn(
  em: EntityManager,
  userId: string,
  id: string,
  body: UpdatePayHistoryRequest,
  now: Date,
  expected?: Date,
): Promise<void> {
  const pay = await lockedPay(em, userId);
  const rows = await rowsOf(em, userId);
  const entries = oldestFirst(rows);
  const saved = entries.find((entry) => entry.id === id);
  const row = rows.find((candidate) => candidate.id === id);
  if (!saved || !row) {
    throw entryNotFound();
  }
  // The profile lock above is the one every write to these rows takes, so the version holds.
  assertVersion(row.updatedAt, expected);
  const current = currentEntry(entries, pay);
  if (current?.id === id && (body.kind !== undefined || body.amount !== undefined)) {
    throw isCurrentPay();
  }
  if (body.correction) {
    if (current?.id !== id) {
      throw cannotPutRight();
    }
    await joinToPayBefore(em, userId, { entries, row });
    return;
  }
  const next: PayEntry = {
    ...saved,
    startMonth: body.startMonth ?? saved.startMonth,
    kind: body.kind ?? saved.kind,
    amount: body.amount ?? saved.amount,
  };
  if (next.kind === "hourly" && next.amount > MAX_HOURLY_RATE) {
    throw new BadRequestException(`amount must be at most ${MAX_HOURLY_RATE} for an hour`);
  }
  assertPayHistory(
    entries.map((entry) => (entry.id === id ? next : entry)),
    current?.id ?? null,
    thisMonth(now),
  );
  await em
    .getRepository(PayHistoryEntry)
    .update(
      { id, userId },
      { startMonth: firstDay(next.startMonth), kind: next.kind, amount: next.amount },
    );
}

export async function deletePayHistoryIn(
  em: EntityManager,
  userId: string,
  id: string,
): Promise<void> {
  const pay = await lockedPay(em, userId);
  const entries = oldestFirst(await rowsOf(em, userId));
  if (!entries.some((entry) => entry.id === id)) {
    throw entryNotFound();
  }
  if (currentEntry(entries, pay)?.id === id) {
    throw isCurrentPay();
  }
  await em.getRepository(PayHistoryEntry).delete({ id, userId });
}
