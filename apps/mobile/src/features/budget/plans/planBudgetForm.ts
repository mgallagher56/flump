import type { SavedBudgetLine, PlanUse } from "@flump/finance-engine/plans";
import type { EntryValues } from "../../../components/BudgetEntryForm/BudgetEntryForm";
import { savedOwnership } from "../../../components/EntryOwnershipField/EntryOwnershipField";
import type { AppBudgetEntry } from "../../../data/budget";
import { ownershipAsked, SOLE } from "../entryRequests";

export type PlanFormUse = Extract<PlanUse, { kind: "add" | "edit" }>;

export const savedBudgetLines = (
  saved: ReadonlyMap<string, AppBudgetEntry>,
): Array<SavedBudgetLine> =>
  [...saved].map(([id, row]) => ({
    ...row,
    id,
    name: row.name ?? "",
    isEssential: row.isEssential === true,
  }));

export function planEntryValues(
  use: PlanFormUse,
  row: AppBudgetEntry | undefined,
  partnerMode: boolean,
): EntryValues | null {
  if (use.kind === "add") {
    const {
      name,
      category,
      amount,
      frequency,
      isIncome,
      isEssential,
      startMonth,
      endMonth,
      oneOff,
    } = use.line;
    return {
      name,
      amount,
      frequency,
      category,
      isEssential,
      isIncome,
      ...(oneOff && { oneOff }),
      dates: { startMonth, endMonth, amountChanges: [] },
      ownership: partnerMode ? SOLE : undefined,
    };
  }
  return row
    ? {
        name: row.name ?? "",
        amount: use.values.amount,
        frequency: row.frequency,
        category: row.category,
        isEssential: row.isEssential === true,
        isIncome: row.isIncome === true,
        dueMonths: row.dueMonths ?? [],
        oneOff: row.oneOff ?? false,
        dates: {
          startMonth: row.startMonth ?? null,
          endMonth: use.values.endMonth,
          amountChanges: use.values.amountChanges,
        },
        ownership: ownershipAsked(savedOwnership(row), partnerMode),
      }
    : null;
}
