/**
 * Business costs: the sums behind what a small company pays for. One home for them, so the phone,
 * the website and the server always show the same figures.
 *
 * The company's money is not the person's own, so nothing here is read by Budget, net worth,
 * breathing room or Self Assessment, and nothing here works out a tax.
 *
 * Amounts go in and come out in whole units of the person's currency with at most two decimal
 * places. Inside, every sum is in whole pennies.
 *
 * Self-contained (no imports), so the phone can load it on its own.
 */

export type BusinessCostFrequency = "monthly" | "yearly" | "once" | "as-you-go";

/** `planned` has not started and `ended` has stopped: neither counts in a total. */
export type BusinessCostStatus = "active" | "planned" | "ended";

export interface BusinessCostInput {
  id: string;
  name: string;
  /** Null only for a pay as you go cost, which has no set amount. */
  amount?: number | null;
  frequency: BusinessCostFrequency;
  status: BusinessCostStatus;
  /** A day it is due, YYYY-MM-DD. A monthly or yearly cost repeats from it. Null when not known. */
  dueDate?: string | null;
  /** How much of the cost is for the business, 1 to 99. Null when all of it is. */
  sharePercent?: number | null;
}

/** The part of a cost that is for the business, to the penny, half a penny rounded up. */
export function businessShare(amount: number, sharePercent: number | null | undefined): number {
  const pennies = Math.round(amount * 100);
  return typeof sharePercent !== "number"
    ? pennies / 100
    : Math.floor((pennies * sharePercent + 50) / 100) / 100;
}

export interface BusinessCostTotals {
  /** Active monthly costs over twelve months plus active yearly costs. */
  aYear: number;
  /** A twelfth of `aYear`, to the penny. */
  aMonth: number;
  /** How many costs are in the totals. */
  regular: number;
}

/**
 * What the regular costs add up to. A cost paid once, one paid as you go, a planned one and an ended
 * one are all left out.
 */
export function businessCostTotals(costs: ReadonlyArray<BusinessCostInput>): BusinessCostTotals {
  let pennies = 0;
  let regular = 0;
  for (const cost of costs) {
    const times = cost.frequency === "monthly" ? 12 : cost.frequency === "yearly" ? 1 : 0;
    if (cost.status !== "active" || typeof cost.amount !== "number" || times === 0) {
      continue;
    }
    pennies += Math.round(businessShare(cost.amount, cost.sharePercent) * 100) * times;
    regular += 1;
  }
  return { aYear: pennies / 100, aMonth: Math.round(pennies / 12) / 100, regular };
}

const pad = (value: number, length: number) => String(value).padStart(length, "0");

/** `date` moved on by whole months, on the last day of a month too short for its day. */
export function addMonthsToDate(date: string, months: number): string {
  const [year = 0, month = 1, day = 1] = date.split("-").map(Number);
  const index = year * 12 + (month - 1) + months;
  const toYear = Math.floor(index / 12);
  const toMonth = index - toYear * 12;
  const lastDay = new Date(Date.UTC(toYear, toMonth + 1, 0)).getUTCDate();
  return `${pad(toYear, 4)}-${pad(toMonth + 1, 2)}-${pad(Math.min(day, lastDay), 2)}`;
}

/** The month a date is in, counted from year 0. */
const monthOf = (date: string) => Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7));

/**
 * The next day a cost is due, `today` included. A monthly or yearly cost repeats from its due date,
 * always counted from that date, so the 31st comes back after a short month. A cost paid once keeps
 * its own date, even when that has passed. Null when there is no date, or the cost has ended.
 */
export function nextBusinessCostDate(
  cost: Pick<BusinessCostInput, "dueDate" | "frequency" | "status">,
  today: string,
): string | null {
  const { dueDate } = cost;
  if (!dueDate || cost.status === "ended") {
    return null;
  }
  if (cost.frequency === "once" || cost.frequency === "as-you-go" || dueDate >= today) {
    return dueDate;
  }
  const step = cost.frequency === "monthly" ? 1 : 12;
  // The due day in the month (or year) that holds today, else the one after it.
  const steps = Math.floor((monthOf(today) - monthOf(dueDate)) / step);
  const here = addMonthsToDate(dueDate, steps * step);
  return here >= today ? here : addMonthsToDate(dueDate, (steps + 1) * step);
}

export interface BusinessCostRow<T extends BusinessCostInput> {
  cost: T;
  /** The business's part of the amount, or null for a cost with no set amount. */
  amount: number | null;
  nextDate: string | null;
}

export interface BusinessCostGroups<T extends BusinessCostInput> {
  active: Array<BusinessCostRow<T>>;
  planned: Array<BusinessCostRow<T>>;
  ended: Array<BusinessCostRow<T>>;
}

/** Soonest due first, then those with no date, each by name. */
function byNextDate(a: BusinessCostRow<BusinessCostInput>, b: BusinessCostRow<BusinessCostInput>) {
  if (a.nextDate !== b.nextDate) {
    if (a.nextDate === null) {
      return 1;
    }
    if (b.nextDate === null) {
      return -1;
    }
    return a.nextDate < b.nextDate ? -1 : 1;
  }
  return a.cost.name.localeCompare(b.cost.name, "en-GB") || (a.cost.id < b.cost.id ? -1 : 1);
}

/** The costs by status, soonest due first, then those with no date, each by name. */
export function groupBusinessCosts<T extends BusinessCostInput>(
  costs: ReadonlyArray<T>,
  today: string,
): BusinessCostGroups<T> {
  const groups: BusinessCostGroups<T> = { active: [], planned: [], ended: [] };
  for (const cost of costs) {
    groups[cost.status].push({
      cost,
      amount:
        typeof cost.amount === "number" ? businessShare(cost.amount, cost.sharePercent) : null,
      nextDate: nextBusinessCostDate(cost, today),
    });
  }
  groups.active.sort(byNextDate);
  groups.planned.sort(byNextDate);
  groups.ended.sort(byNextDate);
  return groups;
}

export interface BusinessPaymentInput {
  /** What was paid, in the person's currency. */
  amount: number;
  /** `owner` when the owner or another of its people paid with their own money. */
  paidBy: "business" | "owner";
  /** How much of the payment was for the business, 1 to 99. Null when all of it was. */
  sharePercent?: number | null;
  /** The day the business paid its owner back. Null until it has. */
  repaidOn?: string | null;
}

/** Whether the business still owes somebody for a payment. */
export const isOwedBack = (payment: BusinessPaymentInput): boolean =>
  payment.paidBy === "owner" && typeof payment.repaidOn !== "string";

export interface BusinessPaymentTotals {
  /** The business's part of every payment, whoever paid. */
  paid: number;
  /** The business's part of what its people paid and have not had back. */
  owedBack: number;
  /** How many payments are in `owedBack`. */
  owedCount: number;
}

/** What the payments add up to. Each one is rounded to the penny before it is added. */
export function businessPaymentTotals(
  payments: ReadonlyArray<BusinessPaymentInput>,
): BusinessPaymentTotals {
  let paid = 0;
  let owed = 0;
  let owedCount = 0;
  for (const payment of payments) {
    const pennies = Math.round(businessShare(payment.amount, payment.sharePercent) * 100);
    paid += pennies;
    if (isOwedBack(payment)) {
      owed += pennies;
      owedCount += 1;
    }
  }
  return { paid: paid / 100, owedBack: owed / 100, owedCount };
}

/** What a business owes one of its people. */
export interface OwedToPerson {
  /** Null for the owner. */
  memberId: string | null;
  owedBack: number;
  owedCount: number;
}

export function owedByPerson(
  payments: ReadonlyArray<BusinessPaymentInput & { paidByMemberId?: string | null }>,
): Array<OwedToPerson> {
  const owed = new Map<string | null, Array<BusinessPaymentInput>>();
  for (const payment of payments) {
    if (isOwedBack(payment)) {
      const memberId = payment.paidByMemberId ?? null;
      owed.set(memberId, [...(owed.get(memberId) ?? []), payment]);
    }
  }
  return [...owed]
    .map(([memberId, theirs]) => {
      const { owedBack, owedCount } = businessPaymentTotals(theirs);
      return { memberId, owedBack, owedCount };
    })
    .sort((a, b) => Number(b.memberId === null) - Number(a.memberId === null));
}

/** Each payment's part for the business and the day it was paid, for the bars by month. */
export const businessPaidAmounts = (
  payments: ReadonlyArray<BusinessPaymentInput & { paidOn: string }>,
): Array<{ date: string; amount: number }> =>
  payments.map((p) => ({ date: p.paidOn, amount: businessShare(p.amount, p.sharePercent) }));
