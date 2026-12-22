/**
 * The Business area's words (owner, 22 December 2026), for the web page and the phone screens, so
 * one edit here changes both.
 *
 * Copy guide rules: plain en-GB, sentence case, no em dashes or exclamation marks. The page is a
 * record, not the company's accounts. It never says that a cost can be claimed, and never judges
 * what a company spends.
 */

import type {
  BusinessCostFrequency,
  BusinessCostRow,
  BusinessCostStatus,
  BusinessCostInput,
} from "@flump/finance-engine/business-costs";

export const BUSINESS_PAGE = {
  title: "Business",
  description:
    "What your company pays for. It is kept apart from your own money, so none of it counts in your budget, net worth or Self Assessment.",
  emptyTitle: "Keep track of what your company costs",
  emptyDescription:
    "List what it pays for and see what that comes to in a month and a year. It stays apart from your own money.",
  start: "Name your business",
  editName: "Edit name",
  addCost: "Add a cost",
  yearTitle: "Regular costs a year",
  yearExplain:
    "Each active monthly cost times 12, plus each active yearly cost. Planned and ended costs are left out, and so is anything paid once or as you go.",
  record: "This is your own record, not the company's accounts.",
  activeTitle: "Costs",
  plannedTitle: "Planned costs",
  plannedDescription: "Not in the totals until you mark them as active.",
  endedTitle: "Ended costs",
  noActiveTitle: "No active costs",
  noActiveDescription: "Add what the company pays for, such as software, insurance or fees.",
  varies: "Varies",
} as const;

export const BUSINESS_NAME_FORM = {
  addTitle: "Name your business",
  editTitle: "Edit business name",
  name: "Business name",
  nameHint: "As you would say it. It does not need to match Companies House.",
  nameMissing: "Enter a name for the business.",
  save: "Save",
  cancel: "Cancel",
} as const;

export const BUSINESS_COST_FORM = {
  addTitle: "Add a cost",
  editTitle: "Edit cost",
  name: "What is it?",
  nameHint: "For example, website hosting or insurance.",
  nameMissing: "Enter what it is.",
  paidTo: "Paid to",
  paidToHint: "The company or person it goes to, if you want to note it.",
  frequency: "How often is it paid?",
  amountOptional: "Leave it empty if it is different every time.",
  chargedHint: "The figure on the bank statement.",
  status: "Status",
  date: "A date it is due",
  dateRepeats: "Any one will do. Flump works out the next one from it.",
  dateWrong: "Enter a full date, or leave it empty.",
  share: "Share for the business",
  shareHint: "Leave it empty if all of it is for the business.",
  shareWrong: "Enter a whole number from 1 to 99, or leave it empty.",
  notes: "Note",
  save: "Save",
  delete: "Delete cost",
  cancel: "Cancel",
} as const;

export const BUSINESS_FREQUENCY: Record<BusinessCostFrequency, string> = {
  monthly: "Every month",
  yearly: "Every year",
  once: "Once",
  "as-you-go": "Pay as you go",
};

export const BUSINESS_STATUS: Record<BusinessCostStatus, string> = {
  active: "Active",
  planned: "Planned",
  ended: "Ended",
};

/** The words under a cost's amount. */
export const BUSINESS_AMOUNT_WORD: Record<BusinessCostFrequency, string> = {
  monthly: "a month",
  yearly: "a year",
  once: "once",
  "as-you-go": "pay as you go",
};

/** "£206.30 a month, from 6 costs". */
export const businessMonthLine = (money: string, costs: number) =>
  `${money} a month, from ${costs} ${costs === 1 ? "cost" : "costs"}`;

/**
 * What is said under a cost's name: who it is paid to, when it is next due, and how its amount came
 * about. `money` writes an amount in a currency, or in the person's own when none is given.
 */
export function businessCostLine(
  row: BusinessCostRow<
    BusinessCostInput & {
      paidTo?: string | null;
      original?: { amount: number; currency: string } | null;
    }
  >,
  write: { money: (amount: number, currency?: string) => string; date: (date: string) => string },
): string {
  const { cost, nextDate } = row;
  const repeats = cost.frequency === "monthly" || cost.frequency === "yearly";
  const parts = [
    cost.paidTo ? `paid to ${cost.paidTo}` : null,
    nextDate ? `${repeats ? "next due" : "due"} ${write.date(nextDate)}` : null,
    cost.original ? `priced at ${write.money(cost.original.amount, cost.original.currency)}` : null,
    cost.sharePercent && typeof cost.amount === "number"
      ? `${cost.sharePercent}% of ${write.money(cost.amount)}`
      : null,
  ].filter((part) => part !== null);
  const line = parts.join(", ");
  return line.charAt(0).toUpperCase() + line.slice(1);
}

export const BUSINESS_CONFIRM = {
  deleteDescription:
    "It goes for good. If you have stopped paying it, you can mark it as ended instead and keep the record.",
  delete: "Delete cost",
} as const;
export const deleteBusinessCostTitle = (name: string) => `Delete ${name}?`;

/** The phone's own lines. */
export const BUSINESS_PHONE = {
  loading: "Loading your business",
  errorTitle: "We could not load your business",
  errorBody: "Nothing has changed. Check your connection and try again.",
  /** No clear answer. Sending the same thing again never adds it twice. */
  saveFailed: "We could not save that. Check your connection and try again.",
  gone: "That cost was deleted somewhere else, so nothing was changed.",
  /** The figures are held from an earlier read, as the last one failed. */
  outOfDate: "We could not get the latest figures, so these may be out of date.",
  openCost: "Opens the cost to change or delete",
} as const;

/** Said once a save lands, so it is seen and read out. */
export const BUSINESS_SAVED = {
  "save-business": "Business name saved",
  "add-cost": "Cost added",
  "update-cost": "Cost saved",
  "delete-cost": "Cost deleted",
} as const;

/** The server refused a change. The page has already reloaded by the time this shows. */
const BUSINESS_REFUSED =
  "That change could not be saved. The page now shows the latest details, so check them and try again.";
/**
 * An add whose first try was saved, or may still be on its way, when its answer was lost. Or there
 * is no room: `BUSINESS_COSTS_MAX` in the API contract.
 */
const BUSINESS_ADD_REFUSED =
  "This cost was not added. It may already be in your costs, so check there first. You can keep up to 500.";

export const businessRefusedLine = (intent: string | undefined, status?: number): string =>
  intent === "add-cost" && (status === 409 || status === 422)
    ? BUSINESS_ADD_REFUSED
    : BUSINESS_REFUSED;
