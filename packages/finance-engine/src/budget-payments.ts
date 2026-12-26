import type { BudgetEntryItem } from "./ai-context-pack.js";
import { takesBudgetPaymentDay } from "./budget-dates.js";
import type { BudgetMonth } from "./budget-dates.js";
import { budgetRowLanding } from "./picture/selectors/budget-totals.js";

/** A cost on the day it leaves the account. */
export interface BudgetPayment {
  /** The line's id in the budget's rows. */
  id: string;
  name: string;
  /** The day in this month: a cost due on the 31st leaves on the last day of a shorter month. */
  day: number;
  /** What leaves that day, in pounds at the person's share. */
  amount: number;
}

export interface BudgetPayments {
  /** This month's costs that have a day, earliest first, then in budget order. */
  payments: Array<BudgetPayment>;
  /** How many of this month's costs could have a day and have none. */
  withoutDay: number;
}

const daysIn = (month: BudgetMonth) =>
  new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).getUTCDate();

/** What leaves the account on which day of a month, from every line whatever its dates. */
export function selectBudgetPayments(
  rows: ReadonlyArray<BudgetEntryItem>,
  month: BudgetMonth,
): BudgetPayments {
  const lastDay = daysIn(month);
  const payments: Array<BudgetPayment> = [];
  let withoutDay = 0;
  for (const row of rows) {
    const amount =
      row.notSet || !takesBudgetPaymentDay(row)
        ? 0
        : Math.round(budgetRowLanding(row, month) * 100) / 100;
    if (amount <= 0) {
      continue;
    }
    if (row.paymentDay) {
      payments.push({
        id: row.id,
        name: row.name,
        day: Math.min(row.paymentDay, lastDay),
        amount,
      });
    } else {
      withoutDay += 1;
    }
  }
  return { payments: payments.sort((a, b) => a.day - b.day), withoutDay };
}
