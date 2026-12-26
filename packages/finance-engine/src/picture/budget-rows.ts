import type { BudgetEntryItem } from "../ai-context-pack.js";
import {
  budgetLineMonths,
  isBudgetMonth,
  isBudgetPaymentDay,
  sortedAmountChanges,
} from "../budget-dates.js";
import type { BudgetAmountChange } from "../budget-dates.js";
import { budgetRowLinkOf } from "./selectors/linked-budget-rows.js";

/**
 * Saved budget rows as any caller holds them, mapped to the engine's budget item. In their own
 * module (E12 S5b) so the mobile app's strip entry can map rows without the whole picture;
 * `build.ts` re-exports them.
 */

/** A budget row as any caller holds it: API JSON, a TypeORM entity or a fixture. */
export interface BudgetRowLike {
  id?: unknown;
  category?: unknown;
  name?: unknown;
  amount?: unknown;
  frequency?: unknown;
  isIncome?: unknown;
  isEssential?: unknown;
  ownership?: unknown;
  sharePercent?: unknown;
  linkKind?: unknown;
  linkAccountId?: unknown;
  startMonth?: unknown;
  endMonth?: unknown;
  amountChanges?: unknown;
  dueMonths?: unknown;
  oneOff?: unknown;
  paymentDay?: unknown;
}

/** A stored number, or null when missing or unreadable. */
function numberFromRow(value: unknown): number | null {
  const n = typeof value === "string" && value !== "" ? Number(value) : value;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
}

/** The readable changes of amount, earliest first. One with no real month or amount is left out. */
function amountChangesFromRow(value: unknown): Array<BudgetAmountChange> {
  if (!Array.isArray(value)) {
    return [];
  }
  return sortedAmountChanges(
    value.flatMap((change: { month?: unknown; amount?: unknown } | null) => {
      const month = change?.month;
      const amount = numberFromRow(change?.amount);
      return isBudgetMonth(month) && amount !== null ? [{ month, amount }] : [];
    }),
  );
}

function billFieldsFromRow(row: BudgetRowLike): Pick<BudgetEntryItem, "dueMonths" | "oneOff"> {
  if (row.oneOff === true) {
    return { oneOff: true };
  }
  const months = Array.isArray(row.dueMonths)
    ? row.dueMonths.filter((m): m is number => Number.isInteger(m) && m >= 1 && m <= 12)
    : [];
  return months.length > 0 ? { dueMonths: [...new Set(months)].sort((a, b) => a - b) } : {};
}

/** Maps one budget row. Unreadable amounts become 0; a missing frequency means monthly. */
export function budgetEntryFromRow(row: BudgetRowLike, index = 0): BudgetEntryItem {
  const amount = Number(row.amount);
  const amountChanges = amountChangesFromRow(row.amountChanges);
  const entry: BudgetEntryItem = {
    id: typeof row.id === "string" && row.id !== "" ? row.id : `budget-${index}`,
    category: typeof row.category === "string" ? row.category : "",
    name: typeof row.name === "string" ? row.name : "",
    amount: Number.isFinite(amount) ? amount : 0,
    frequency:
      typeof row.frequency === "string" && row.frequency !== "" ? row.frequency : "monthly",
    isIncome: row.isIncome === true,
    isEssential: row.isEssential === true,
    ownership: row.ownership === "joint" ? "joint" : "sole",
    sharePercent: numberFromRow(row.sharePercent),
    // A linked row's stored amount is never read: the linked-rows selector resolves it.
    ...(budgetRowLinkOf(row.linkKind) ? { linkKind: budgetRowLinkOf(row.linkKind) } : {}),
    // The account a savings or debt line reads; null once that account is deleted.
    ...(typeof row.linkAccountId === "string" && row.linkAccountId !== ""
      ? { linkAccountId: row.linkAccountId }
      : {}),
    ...budgetLineMonths(row),
    ...billFieldsFromRow(row),
    ...(isBudgetPaymentDay(row.paymentDay) && { paymentDay: row.paymentDay }),
  };
  // Only where the line has some: a line without is mapped exactly as it always was.
  return amountChanges.length > 0 ? { ...entry, amountChanges } : entry;
}
