import { defaultIsEssential, INCOME_CATEGORY } from "@flump/finance-engine";

/**
 * A new line's Essential default: spending is essential except everyday expenses, and savings
 * start off (owner item 28). Income is always counted, so it has no switch.
 */
export const defaultEssential = (category: string): boolean =>
  category === INCOME_CATEGORY || (category !== "expenses" && defaultIsEssential(category));
