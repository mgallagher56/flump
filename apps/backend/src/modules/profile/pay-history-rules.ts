import { usesUkRules } from "@flump/api-contract";
import { heldPay, samePay } from "@flump/finance-engine";
import type { PayAnswers, SavedPay } from "@flump/finance-engine";
import { BadRequestException, ConflictException } from "@nestjs/common";

export type Pay = SavedPay;

/** A saved change of pay. `startMonth` is "YYYY-MM", or null when nobody has said when it began. */
export interface PayEntry extends Pay {
  id: string;
  startMonth: string | null;
}

/** What a change of pay does to the history. */
export interface PayHistoryPlan {
  insert: Array<Pay & { startMonth: string | null }>;
  update: { id: string; pay: Pay } | null;
  remove: string | null;
}

const NOTHING: PayHistoryPlan = { insert: [], update: null, remove: null };

export const payOf = (profile: PayAnswers & { country: string }): Pay | null =>
  heldPay(profile, usesUkRules(profile.country));

/** Oldest first: the row with no month, then by month. */
export const byStartMonth = (
  a: Pick<PayEntry, "startMonth">,
  b: Pick<PayEntry, "startMonth">,
): number => (a.startMonth ?? "").localeCompare(b.startMonth ?? "");

/** Whether the newest row is the pay the profile holds now, so it follows Edit pay details. */
export const currentEntry = (
  entries: ReadonlyArray<PayEntry>,
  now: Pay | null,
): PayEntry | null => {
  const newest = entries.at(-1);
  return newest && samePay(newest, now) ? newest : null;
};

const beforeCurrent = () =>
  new BadRequestException({
    code: "pay_month_too_early",
    message: "payPaidFrom must not be before the month your last pay began",
  });

/**
 * What saving a different pay does to the history (`entries` oldest first).
 *
 * - The first change also saves the pay held until then, with no month, as nobody was asked.
 * - A second change in one month replaces that month's row: it was paid from the same month.
 * - A correction puts right the newest row and says nothing about a rise or a cut. When that makes
 *   it the same as the row before, the two are one.
 * - Pay saved again unchanged adds nothing. Pay that is cleared is kept, unless clearing it is a
 *   correction: then it was never paid, so its row goes.
 */
export function planPayChange({
  entries,
  before,
  after,
  from,
  correction,
}: {
  entries: ReadonlyArray<PayEntry>;
  before: Pay | null;
  after: Pay | null;
  /** The month the new pay was paid from, or null when it was not said. */
  from: { month: string; said: boolean };
  correction: boolean;
}): PayHistoryPlan {
  if (samePay(before, after)) {
    return NOTHING;
  }
  const newest = entries.at(-1);
  if (after === null) {
    if (!newest && before !== null && !correction) {
      return { ...NOTHING, insert: [{ ...before, startMonth: null }] };
    }
    return correction && newest && samePay(newest, before)
      ? { ...NOTHING, remove: newest.id }
      : NOTHING;
  }
  if (!newest) {
    if (before === null || correction) {
      return { ...NOTHING, insert: [{ ...after, startMonth: from.said ? from.month : null }] };
    }
    return {
      ...NOTHING,
      insert: [
        { ...before, startMonth: null },
        { ...after, startMonth: from.month },
      ],
    };
  }
  const sameMonth = newest.startMonth === from.month;
  if (correction || sameMonth) {
    return samePay(entries.at(-2) ?? null, after)
      ? { ...NOTHING, remove: newest.id }
      : { ...NOTHING, update: { id: newest.id, pay: after } };
  }
  if (newest.startMonth !== null && newest.startMonth > from.month) {
    throw beforeCurrent();
  }
  return samePay(newest, after)
    ? NOTHING
    : { ...NOTHING, insert: [{ ...after, startMonth: from.month }] };
}

/**
 * The rules a typed history keeps, checked on the rows as they would be saved: one row a month,
 * none still to come, and the pay on the profile last.
 */
export function assertPayHistory(
  entries: ReadonlyArray<PayEntry>,
  currentId: string | null,
  thisMonth: string,
): void {
  const sorted = [...entries].sort(byStartMonth);
  if (sorted.some((row) => row.startMonth !== null && row.startMonth > thisMonth)) {
    throw new BadRequestException("startMonth must not be after this month (UK)");
  }
  if (new Set(sorted.map((row) => row.startMonth)).size !== sorted.length) {
    throw new ConflictException({
      code: "conflict",
      message: "You already have pay saved from this month.",
    });
  }
  if (currentId === null || sorted.at(-1)?.id === currentId) {
    return;
  }
  const current = sorted.find((row) => row.id === currentId);
  throw new ConflictException({
    code: "conflict",
    message:
      current?.startMonth === null
        ? "Add the month your pay now began first."
        : "Earlier pay must begin before the pay you have now.",
  });
}
