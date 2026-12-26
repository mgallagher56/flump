import { BudgetEntry } from "../../entities/budget-entry.entity";
import { GIVEN_ONCE, OWNER, ROW_ID, WRITTEN_AT, table } from "../../user-data/user-data";
import type { ExportRow, StoredValue } from "../../user-data/user-data";

/**
 * A budget line linked to a saved fact stores no amount of its own: its stored 0 is never a
 * figure, so the export says so with null. The fact itself is in the profile section.
 */
function unlessLinked(stored: StoredValue, row: ExportRow): StoredValue {
  return row.linkKind ? null : stored;
}

export const BUDGET_ENTRIES = table({
  entity: BudgetEntry,
  key: "budgetEntries",
  deleteOnErasure: true,
  export: {
    shape: "rows",
    columns: [
      "id",
      "category",
      "name",
      "amount",
      "frequency",
      "isIncome",
      "isPrimaryIncome",
      "isEssential",
      "notes",
      "isDefault",
      "ownership",
      "sharePercent",
      "linkKind",
      "linkAccountId",
      "createdAt",
      "updatedAt",
      // Budget lines with dates (AddBudgetEntryDates1798100000000), after the existing columns.
      "startMonth",
      "endMonth",
      "amountChanges",
      "dueMonths",
      "oneOff",
      "paymentDay",
    ],
    excluded: { userId: GIVEN_ONCE },
    orderBy: ["id"],
    batchSize: 500,
    holds: "data",
    exported: { amount: unlessLinked },
  },
  reset: { kind: "financial-clear", reason: "income and outgoings are financial data" },
  valueMap: {
    facts: {
      category: "budget-entries",
      name: "budget-entries",
      amount: "budget-entries",
      frequency: "budget-entries",
      isIncome: "budget-entries",
      isPrimaryIncome: "budget-entries",
      isEssential: "budget-entries",
      notes: "budget-entries",
      isDefault: "budget-entries",
      ownership: "budget-entries",
      sharePercent: "budget-entries",
      linkKind: "budget-entry-link-kind",
      linkAccountId: "budget-entry-link-account",
      startMonth: "budget-entry-dates",
      endMonth: "budget-entry-dates",
      amountChanges: "budget-entry-dates",
      dueMonths: "budget-entry-bills",
      oneOff: "budget-entry-bills",
      paymentDay: "budget-entry-payment-day",
    },
    notFacts: { id: ROW_ID, userId: OWNER, createdAt: WRITTEN_AT, updatedAt: WRITTEN_AT },
  },
});
