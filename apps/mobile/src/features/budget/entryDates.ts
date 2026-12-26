import { sortedAmountChanges } from "@flump/finance-engine/budget";
import type { BudgetDatesValues } from "@flump/finance-engine/budget";
import type { ValidEntryValues } from "../../components/BudgetEntryForm/BudgetEntryForm";
import type { AppBudgetEntry } from "../../data/budget";

/** A saved row's dates, every part said. */
export function savedDates(row: AppBudgetEntry): BudgetDatesValues {
  return {
    startMonth: row.startMonth ?? null,
    endMonth: row.endMonth ?? null,
    amountChanges: sortedAmountChanges(row.amountChanges ?? []),
  };
}

/** The dates of a new entry: only the ones it has, so an entry with none sends none. */
export function addedDates({ startMonth, endMonth, amountChanges }: BudgetDatesValues) {
  return {
    ...(startMonth ? { startMonth } : null),
    ...(endMonth ? { endMonth } : null),
    ...(amountChanges.length > 0 ? { amountChanges } : null),
  };
}

/**
 * Only the dates that were changed here: a change kept offline, or sent again after another device
 * saved, then leaves the ones set there alone.
 */
export function changedDates(
  next: BudgetDatesValues,
  was: BudgetDatesValues,
): Partial<BudgetDatesValues> {
  return {
    ...(next.startMonth === was.startMonth ? null : { startMonth: next.startMonth }),
    ...(next.endMonth === was.endMonth ? null : { endMonth: next.endMonth }),
    ...(JSON.stringify(next.amountChanges) === JSON.stringify(was.amountChanges)
      ? null
      : { amountChanges: next.amountChanges }),
  };
}

type EntryBill = Pick<ValidEntryValues, "dueMonths" | "oneOff" | "paymentDay">;

export function addedBill({ dueMonths = [], oneOff, paymentDay }: EntryBill) {
  return {
    ...(dueMonths.length > 0 ? { dueMonths } : null),
    ...(oneOff ? { oneOff } : null),
    ...(paymentDay ? { paymentDay } : null),
  };
}

export function changedBill(
  { dueMonths = [], oneOff = false, paymentDay = null }: EntryBill,
  was: AppBudgetEntry,
): Partial<Required<EntryBill>> {
  return {
    ...(dueMonths.join() === (was.dueMonths ?? []).join() ? null : { dueMonths }),
    ...(oneOff === (was.oneOff ?? false) ? null : { oneOff }),
    ...(paymentDay === (was.paymentDay ?? null) ? null : { paymentDay }),
  };
}
