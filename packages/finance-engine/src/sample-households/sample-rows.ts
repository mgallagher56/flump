import type { BudgetEntryItem } from "../ai-context-pack.js";
import type { FinancialPictureInput } from "../picture/input.js";
import type { TaxRecord } from "../tax-calculator.js";

/**
 * A sample household's saved rows: the picture input with its tax records always present (an
 * empty list for the samples), the same shape as the engine's test personas.
 */
export type SampleHouseholdFixture = FinancialPictureInput & { taxRecords: Array<TaxRecord> };

/** The essentials in a sample budget: housing, bills, food and debt payments (as the app models them). */
const ESSENTIAL_CATEGORIES: ReadonlySet<string> = new Set(["housing", "bills", "food", "debt"]);

/**
 * A monthly budget row for the sample households. Shipped sample data, so it is built here rather
 * than with the engine's test fixture builders, and kept small (the marketing area pages load it
 * first): a sample has one row per category, so the category is the row's id too; the "income"
 * row is the income, and housing, bills, food and debt payments are the essentials.
 */
export function monthlyBudgetRow(category: string, name: string, amount: number): BudgetEntryItem {
  return {
    id: category,
    category,
    name,
    amount,
    frequency: "monthly",
    isIncome: category === "income",
    isEssential: ESSENTIAL_CATEGORIES.has(category),
  };
}
