/**
 * Business money and dates: the sums behind what a small company has in the bank, what it earned
 * and paid each month, and which of its deadlines comes next. One home for them, so the phone, the
 * website and the server always show the same.
 *
 * As in `business-costs`, nothing here is read by Budget, net worth, breathing room or Self
 * Assessment, nothing here works out a tax, and every sum is in whole pennies inside.
 */
import {
  addMonthsToDate,
  businessCostTotals,
  businessPaidAmounts,
  businessShare,
} from "./business-costs.js";
import type { BusinessCostInput, BusinessPaymentInput } from "./business-costs.js";

export interface BusinessMoneyInInput {
  amount: number;
  /** YYYY-MM-DD. */
  receivedOn: string;
  /** `owner` is money its owner put in, which it did not earn. */
  kind: "sales" | "owner" | "other";
}

const DAY_MS = 86_400_000;
const pennies = (amount: number) => Math.round(amount * 100);

/**
 * What the business should have in the bank `today`: the balance as it was typed, at the end of its
 * day, then everything recorded since. A payment the business made took the whole amount out of its
 * bank, whatever part of it was for the business. One its owner made took nothing out until the day
 * they were paid back, and then only the business's part. A record dated ahead has not happened. A
 * balance dated ahead is given back as typed, so a form should refuse one.
 */
export function businessBalanceToday(
  balance: { amount: number; date: string },
  records: {
    payments: ReadonlyArray<BusinessPaymentInput & { paidOn: string }>;
    moneyIn: ReadonlyArray<BusinessMoneyInInput>;
  },
  today: string,
): { amount: number; changed: boolean } {
  const since = (date: string | null | undefined): boolean =>
    typeof date === "string" && date > balance.date && date <= today;
  let total = pennies(balance.amount);
  let changed = false;
  for (const { amount, receivedOn } of records.moneyIn) {
    if (since(receivedOn)) {
      total += pennies(amount);
      changed = true;
    }
  }
  for (const payment of records.payments) {
    if (payment.paidBy === "business" && since(payment.paidOn)) {
      total -= pennies(payment.amount);
      changed = true;
    }
    if (payment.paidBy === "owner" && since(payment.repaidOn)) {
      total -= pennies(businessShare(payment.amount, payment.sharePercent));
      changed = true;
    }
  }
  return { amount: total / 100, changed };
}

/**
 * How many months of its regular costs a balance pays for if no more money comes in, to one decimal
 * place, rounded down so that it never says longer than is so. None when nothing is left. Null when
 * there are no regular costs to divide by. A shared cost counts in full, as the whole of it leaves
 * the bank when the business pays the bill.
 */
export function businessMonthsCovered(
  balance: number,
  costs: ReadonlyArray<BusinessCostInput>,
): number | null {
  const whole = costs.map((cost) => ({ ...cost, sharePercent: null }));
  const aYear = pennies(businessCostTotals(whole).aYear);
  if (aYear <= 0) {
    return null;
  }
  return balance <= 0 ? 0 : Math.floor((pennies(balance) * 120) / aYear) / 10;
}

export interface BusinessMonth {
  /** YYYY-MM. */
  month: string;
  /** Sales and other money in. What its owner put in is left out: the business did not earn it. */
  earned: number;
  /** The business's part of every payment made in the month, whoever paid. */
  paid: number;
  /** Money its owner put in. */
  putIn: number;
}

/**
 * The last `count` months, the one `today` is in first. A month with nothing in it is all noughts,
 * and a record dated ahead has not happened, as in the balance.
 */
export function businessMonths(
  records: {
    payments: ReadonlyArray<BusinessPaymentInput & { paidOn: string }>;
    moneyIn: ReadonlyArray<BusinessMoneyInInput>;
  },
  today: string,
  count = 12,
): Array<BusinessMonth> {
  const first = `${today.slice(0, 7)}-01`;
  const months = new Map(
    Array.from({ length: count }, (_, back) => [
      addMonthsToDate(first, -back).slice(0, 7),
      { earned: 0, paid: 0, putIn: 0 },
    ]),
  );
  for (const { date, amount } of businessPaidAmounts(records.payments)) {
    const month = months.get(date.slice(0, 7));
    if (month && date <= today) {
      month.paid += pennies(amount);
    }
  }
  for (const { amount, receivedOn, kind } of records.moneyIn) {
    const month = months.get(receivedOn.slice(0, 7));
    if (month && receivedOn <= today) {
      month[kind === "owner" ? "putIn" : "earned"] += pennies(amount);
    }
  }
  return [...months].map(([month, sums]) => ({
    month,
    earned: sums.earned / 100,
    paid: sums.paid / 100,
    putIn: sums.putIn / 100,
  }));
}

/** One business year, or any run of days. Both days are in it, YYYY-MM-DD. */
export interface BusinessPeriod {
  from: string;
  to: string;
}

/** The twelve whole months before the one `today` is in: a start that the person changes to theirs. */
export function lastTwelveMonths(today: string): BusinessPeriod {
  const [year = 0, month = 1] = today.split("-").map(Number);
  const to = addMonthsToDate("2000-01-31", (year - 2000) * 12 + month - 2);
  return { from: addMonthsToDate(`${today.slice(0, 7)}-01`, -12), to };
}

/** The most days a year pack covers, as the server has it: 18 months, for a company's first year. */
export const BUSINESS_YEAR_MAX_DAYS = 550;

/** How many days a period is, the first and the last included. */
export const daysInPeriod = ({ from, to }: BusinessPeriod): number =>
  (Date.parse(to) - Date.parse(from)) / DAY_MS + 1;

export interface BusinessYear<P, M> {
  /** The records dated in it, earliest first. */
  payments: Array<P>;
  moneyIn: Array<M>;
  ownerPaid: Array<P>;
  sales: number;
  /** Money in that was neither sales nor its owner's. */
  other: number;
  /** Money its owner put in. */
  putIn: number;
  /** The business's part of every payment in the year, and who made them. */
  paid: number;
  paidByBusiness: number;
  paidByOwner: number;
  /** What the owner was paid back in the year, and was still owed at the end of its last day. */
  repaid: number;
  owedAtEnd: number;
}

type OwnerPayment = Pick<BusinessPaymentInput, "repaidOn"> & { paidOn: string };

/** One typed as paid back before it was paid was never owed, so it counts on the day it was paid. */
const paidBackOn = ({ paidOn, repaidOn }: OwnerPayment): string | null =>
  typeof repaidOn !== "string" ? null : repaidOn < paidOn ? paidOn : repaidOn;

/** Whether the business still owed its owner for a payment at the end of a period. */
export function isOwedAtEnd(payment: OwnerPayment, { to }: BusinessPeriod): boolean {
  const back = paidBackOn(payment);
  return payment.paidOn <= to && (back === null || back > to);
}

export function businessYear<
  P extends BusinessPaymentInput & { paidOn: string },
  M extends BusinessMoneyInInput,
>(
  records: { payments: ReadonlyArray<P>; moneyIn: ReadonlyArray<M> },
  { from, to }: BusinessPeriod,
): BusinessYear<P, M> {
  const inYear = (date: string | null): boolean => date !== null && date >= from && date <= to;
  const owedAt = (payment: P): boolean => isOwedAtEnd(payment, { from, to });

  const payments = records.payments
    .filter((p) => inYear(p.paidOn))
    .sort((a, b) => a.paidOn.localeCompare(b.paidOn));
  const moneyIn = records.moneyIn
    .filter((m) => inYear(m.receivedOn))
    .sort((a, b) => a.receivedOn.localeCompare(b.receivedOn));
  const ownerPaid = records.payments
    .filter((p) => p.paidBy === "owner" && (owedAt(p) || inYear(paidBackOn(p))))
    .sort((a, b) => a.paidOn.localeCompare(b.paidOn));

  const received = (kind: BusinessMoneyInInput["kind"]) =>
    moneyIn.reduce((sum, m) => (m.kind === kind ? sum + pennies(m.amount) : sum), 0) / 100;
  const part = (rows: ReadonlyArray<P>, counts: (payment: P) => boolean) =>
    rows.reduce(
      (sum, p) => (counts(p) ? sum + pennies(businessShare(p.amount, p.sharePercent)) : sum),
      0,
    ) / 100;
  return {
    payments,
    moneyIn,
    ownerPaid,
    sales: received("sales"),
    other: received("other"),
    putIn: received("owner"),
    paid: part(payments, () => true),
    paidByBusiness: part(payments, (p) => p.paidBy === "business"),
    paidByOwner: part(payments, (p) => p.paidBy === "owner"),
    repaid: part(ownerPaid, (p) => inYear(paidBackOn(p))),
    owedAtEnd: part(ownerPaid, owedAt),
  };
}

export interface BusinessDateInput {
  id: string;
  name: string;
  /** YYYY-MM-DD. */
  dueOn: string;
  repeats: "never" | "monthly" | "quarterly" | "yearly";
  /** The day it was last done. */
  doneOn?: string | null;
}

/** Whether a deadline is over: it never comes round again, and it was done. */
export const isBusinessDateDone = (date: BusinessDateInput): boolean =>
  date.repeats === "never" && typeof date.doneOn === "string";

const REPEAT_MONTHS = { monthly: 1, quarterly: 3, yearly: 12 } as const;

/**
 * The date to suggest once a repeating deadline is done, for the person to agree or change: the
 * same day of the month, or the last one where the month is shorter. The next is then counted from
 * that earlier day, so a suggestion can come early but never late. Null when it does not repeat.
 */
export const suggestedNextBusinessDate = ({
  dueOn,
  repeats,
}: Pick<BusinessDateInput, "dueOn" | "repeats">): string | null =>
  repeats === "never" ? null : addMonthsToDate(dueOn, REPEAT_MONTHS[repeats]);

export interface BusinessDateGroups<T extends BusinessDateInput> {
  /** Its day has passed and it has not been marked as done. */
  passed: Array<T>;
  /** Today or later. */
  ahead: Array<T>;
  /** Over, latest done first. */
  done: Array<T>;
}

const compare = (a: string, b: string) => (a === b ? 0 : a < b ? -1 : 1);

const byDueDate = (a: BusinessDateInput, b: BusinessDateInput) =>
  compare(a.dueOn, b.dueOn) || a.name.localeCompare(b.name, "en-GB") || compare(a.id, b.id);

/** The deadlines by where they stand on `today`, soonest first. */
export function groupBusinessDates<T extends BusinessDateInput>(
  dates: ReadonlyArray<T>,
  today: string,
): BusinessDateGroups<T> {
  const open = dates.filter((date) => !isBusinessDateDone(date)).sort(byDueDate);
  return {
    passed: open.filter((date) => date.dueOn < today),
    ahead: open.filter((date) => date.dueOn >= today),
    done: dates
      .filter(isBusinessDateDone)
      .sort((a, b) => compare(b.doneOn ?? "", a.doneOn ?? "") || byDueDate(a, b)),
  };
}

/**
 * The done day to save with a changed deadline. One that never repeats is over once it is done, and
 * one that does only remembers the last time, so a done day is dropped when a deadline goes from
 * one to the other: it was about something else.
 */
export const keptDoneOn = (
  saved: Pick<BusinessDateInput, "repeats"> | null,
  repeats: BusinessDateInput["repeats"],
  doneOn: string | null,
): string | null =>
  saved !== null && (saved.repeats === "never") === (repeats === "never") ? doneOn : null;
