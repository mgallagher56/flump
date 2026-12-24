import type { OneOffDraftProblem } from "@flump/finance-engine/budget";
import type { BudgetMonth } from "@flump/finance-engine/budget-dates";
import { budgetMonthLabel, exactMoney, HOUSING_FORM } from "./budget.js";

/** The last choice in "How often". */
export const ONCE_OPTION = { value: "once", label: "Once" } as const;

/** The card on Budget that lists what is due. */
export const BILLS_CARD = {
  title: "Yearly and one-off bills",
  description: "What is due over the next 12 months",
  setAside: "To set aside each month",
  covered: "Setting this aside from now covers every bill here when it is due.",
  startingAmountAfter:
    "needs to be put by already for every bill here to be covered when it is due.",
  bill: { one: "bill", other: "bills" },
  noMonthTitle: "No month yet",
  noMonthDescription: "A twelfth counts every month. Say when each is paid to list it above.",
} as const;

/** The months a yearly entry is paid in. */
export const DUE_MONTHS = {
  add: "Add months",
  change: "Change months",
  remove: "Remove months",
  removed: "Months removed.",
  title: (name: string) => (name ? `When ${name} is paid` : "When this entry is paid"),
  description: "A twelfth still counts every month. The months say when it is due.",
  label: "Paid in",
  hint: "Pick more than one if it is paid in equal parts.",
  save: "Save months",
  /** Phone: back to the entry, which is saved with them. */
  use: "Use these months",
  saveFailed: "We could not save these months. Nothing has changed. Try again.",
} as const;

/** An entry that happens once: a cost to set aside for, or money that arrives. */
export const ONE_OFF = {
  change: "Change",
  title: (name: string, isIncome: boolean) =>
    name ? `${name}, once` : isIncome ? "Money in once" : "A cost that happens once",
  total: "Total",
  /** Money in is typed after tax, as every other income entry is. */
  incomeHint: "The amount you get, after any tax.",
  due: "Due",
  arrives: "Arrives",
  from: "Set aside from",
  fromInfo:
    "The first month you put money aside for it. Choose the month it is due to pay it in one go.",
  save: "Save",
  use: "Use this",
  saveFailed: "We could not save this. Nothing has changed. Try again.",
} as const;

/** What is wrong with a one-off's field, said beside it. */
export function oneOffProblemText(problem: OneOffDraftProblem): string {
  if (problem === "amount") {
    return HOUSING_FORM.amountProblem(false);
  }
  return problem === "fromAfterDue"
    ? "This must be the month it is due or earlier."
    : "Choose a month.";
}

/** What a filled-in one-off does to the budget: "£300 a month counts from January 2027 to August 2027." */
export function oneOffPreview(monthly: number, from: BudgetMonth, due: BudgetMonth): string {
  return from === due
    ? `${exactMoney(monthly)} counts in ${budgetMonthLabel(due)} only.`
    : `${exactMoney(monthly)} a month counts from ${budgetMonthLabel(from)} to ${budgetMonthLabel(due)}.`;
}
