import type { BudgetEntryItem } from "../ai-context-pack.js";
import type { FinancialPictureInput } from "../picture/input.js";
import type { TaxRecord } from "../tax-calculator.js";

/**
 * A sample household's saved rows: the picture input with its tax records always present (an
 * empty list for the samples), the same shape as the engine's test personas.
 */
export type SampleHouseholdFixture = FinancialPictureInput & { taxRecords: Array<TaxRecord> };

/**
 * A monthly budget row for the sample households. Shipped sample data, so it is built here rather
 * than with the engine's test fixture builders.
 */
export function monthlyBudgetRow(
  id: string,
  category: string,
  name: string,
  amount: number,
  flags: { isIncome?: boolean; isEssential?: boolean } = {},
): BudgetEntryItem {
  return {
    id,
    category,
    name,
    amount,
    frequency: "monthly",
    isIncome: flags.isIncome ?? false,
    isEssential: flags.isEssential ?? false,
  };
}
