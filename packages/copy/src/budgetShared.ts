/**
 * The budget words other pages read too (the Dashboard, Savings and imports on web), read by web and
 * the phone, so one edit here changes both. Their own small file, so those pages do not load the
 * whole Budget page's words. The phone's Budget screens read them through `budget.ts`.
 */

export const BREATHING_ROOM_WORDS = {
  label: "Breathing room",
  description: "How long your savings would cover the essentials.",
  /** Behind web's info tip; the phone shows it under the description. */
  detail:
    "Savings means the accounts you can draw on: your current, savings and investment accounts. The essentials are your essential spending and minimum debt payments.",
  moneyToDrawOn: "Money to draw on",
} as const;

/** The standard categories' names; any other is its own name with a capital. */
export const BASE_CATEGORY_LABELS: Record<string, string> = {
  housing: "Housing",
  bills: "Bills",
  expenses: "Expenses",
  savings: "Savings",
  income: "Income",
};

export function categoryLabel(category: string): string {
  return BASE_CATEGORY_LABELS[category] ?? category.charAt(0).toUpperCase() + category.slice(1);
}

/** The entry form's frequency names, in its order. */
export const FREQUENCY_OPTIONS = [
  { value: "monthly", label: "Monthly" },
  { value: "annual", label: "Yearly" },
  { value: "weekly", label: "Weekly" },
] as const;
