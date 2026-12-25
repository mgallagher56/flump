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
  BusinessPaymentInput,
} from "@flump/finance-engine/business-costs";
import {
  BUSINESS_PEOPLE,
  BUSINESS_PEOPLE_SAVED,
  businessPeopleRefusedLine,
} from "./businessPeople.js";
import type { BusinessFaces } from "./businessPeople.js";
import { BUSINESS_ADD } from "./spaces.js";

export const BUSINESS_PAGE = {
  title: "Business",
  description:
    "See what your company pays, what it earns and which dates it has to meet. It is kept apart from your own money, so none of it counts in your budget, net worth or Self Assessment.",
  emptyTitle: "Keep track of what your company costs",
  emptyDescription:
    "List what it pays for and see what that comes to in a month and a year. It stays apart from your own money.",
  start: "Name your business",
  editName: "Edit name",
  addCost: BUSINESS_ADD.cost,
  yearTitle: "Regular costs a year",
  yearExplain:
    "Each active monthly cost is multiplied by 12 and added to the active yearly costs. Planned and ended costs are left out, and so is anything paid once or as you go.",
  record: "This is your own record, not the company's accounts.",
  costsTitle: "Costs",
  /** The browser tab's title. */
  costsTab: "Business costs",
  costsDescription: "See what your company pays for and when each cost is next due.",
  comingUpTitle: "Coming up",
  activeTitle: "Active costs",
  plannedTitle: "Planned costs",
  plannedDescription: "Not in the totals until you mark them as active.",
  endedTitle: "Ended costs",
  noActiveTitle: "No active costs",
  noActiveDescription: "Add what the company pays for, such as software, insurance or fees.",
  varies: "Varies",
  addPayment: BUSINESS_ADD.payment,
  owedTitle: "Owed back to you",
  owedDescription:
    "The business's part of what you paid with your own money and have not marked as paid back.",
  /** The same two once there are other people in the business. */
  owedToAllTitle: "Owed back",
  owedToAllDescription:
    "The business's part of what each person paid with their own money and has not had back.",
  repay: "Mark as paid back",
  paymentsTitle: "Payments",
  /** The browser tab's title. */
  paymentsTab: "Business payments",
  paymentsDescription: "See what has been paid for the business and what it owes back.",
  allPaymentsTitle: "All payments",
  noPaymentsTitle: "No payments yet",
  noPaymentsDescription: "Add what has been paid and its receipt if you have one.",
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

export const BUSINESS_PAYMENT_FORM = {
  addTitle: "Add a payment",
  editTitle: "Edit payment",
  cost: "Which cost is it for?",
  noCost: "None of these",
  name: "What was it for?",
  nameMissing: "Enter what it was for.",
  paidOn: "Date paid",
  paidOnMissing: "Enter the full date it was paid.",
  paidBy: "Who paid?",
  repaidOn: "Date the business paid it back",
  repaidHint: "Leave it empty until it has.",
  receipt: "Receipt",
  viewReceipt: "View",
  delete: "Delete payment",
} as const;

export const BUSINESS_PAID_BY: Record<BusinessPaymentInput["paidBy"], string> = {
  business: "The business",
  owner: "Me",
};

/** Stands for the owner among those who can have paid, as the owner has no row of their own. */
export const OWNER_PAID = "owner";

export const businessPayers = (
  { ownerName, people, memberId }: BusinessFaces,
  named: string | null = null,
) => {
  const reader = memberId ?? OWNER_PAID;
  const all = [
    { value: OWNER_PAID, label: ownerName ?? BUSINESS_PEOPLE.ownerUnnamed },
    ...people
      .filter(({ id, left }) => !left || id === named)
      .map(({ id, name }) => ({ value: id, label: name })),
  ];
  return [
    { value: reader, label: BUSINESS_PAID_BY.owner },
    ...all.filter(({ value }) => value !== reader),
  ];
};

export const BUSINESS_REPAY_FORM = {
  title: "Mark as paid back",
  date: "Date the business paid it back",
  dateMissing: "Enter the full date it was paid back.",
  part: "If only some of it was paid back, open each of those payments and add the date there.",
  save: "Mark as paid back",
} as const;

const paymentCount = (payments: number) => `${payments} ${payments === 1 ? "payment" : "payments"}`;

/** "£46.20 for 3 payments". */
export const businessOwedLine = (money: string, payments: number) =>
  `${money} for ${paymentCount(payments)}`;

/** "£1,204.10 paid so far, in 12 payments". */
export const businessPaidLine = (money: string, payments: number) =>
  `${money} paid so far, in ${paymentCount(payments)}.`;

/** The label of a figure that is owed: "3 payments you made". `name` is null for the reader. */
export const businessOwedLabel = (payments: number, name: string | null) =>
  `${paymentCount(payments)} ${name ?? "you"} made`;

/** Said under the amount of a payment not yet paid back. `name` is null for the reader. */
export const businessOwedWord = (name: string | null) => `owed back to ${name ?? "you"}`;

/** Starts with the words on the button: "Mark as paid back to Priya". */
export const businessRepayLabel = (name: string | null) =>
  `${BUSINESS_PAGE.repay} to ${name ?? "you"}`;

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
  return sentence([
    cost.paidTo ? `paid to ${cost.paidTo}` : null,
    nextDate ? `${repeats ? "next due" : "due"} ${write.date(nextDate)}` : null,
    ...howItCameAbout(cost, write.money),
  ]);
}

const sentence = (parts: ReadonlyArray<string | null>): string => {
  const line = parts.filter((part) => part !== null).join(", ");
  return line.charAt(0).toUpperCase() + line.slice(1);
};

const howItCameAbout = (
  priced: {
    amount?: number | null | undefined;
    sharePercent?: number | null | undefined;
    original?: { amount: number; currency: string } | null | undefined;
  },
  money: (amount: number, currency?: string) => string,
) => [
  priced.original ? `priced at ${money(priced.original.amount, priced.original.currency)}` : null,
  priced.sharePercent && typeof priced.amount === "number"
    ? `${priced.sharePercent}% of ${money(priced.amount)}`
    : null,
];

/** What is said under a payment's name: "Paid 3 Dec 2026 to Railway, priced at US$5.00, with a receipt". */
export const businessPaymentLine = (
  payment: BusinessPaymentInput & {
    paidOn: string;
    paidTo?: string | null;
    original?: { amount: number; currency: string } | null;
    receiptFilename?: string | null;
  },
  write: { money: (amount: number, currency?: string) => string; date: (date: string) => string },
): string =>
  sentence([
    `paid ${write.date(payment.paidOn)}${payment.paidTo ? ` to ${payment.paidTo}` : ""}`,
    ...howItCameAbout(payment, write.money),
    payment.receiptFilename ? "with a receipt" : null,
  ]);

/** Said under the amount of a payment the person made: what became of it. */
export const businessRepaidLine = (date: string) => `paid back ${date}`;

export const BUSINESS_CONFIRM = {
  deleteDescription:
    "It goes for good. If you have stopped paying it, you can mark it as ended instead and keep the record.",
  delete: "Delete cost",
  deletePaymentDescription: "It goes for good, and so does its receipt.",
  deletePayment: "Delete payment",
} as const;
export const deleteBusinessCostTitle = (name: string) => `Delete ${name}?`;

/** The phone's own lines. */
export const BUSINESS_PHONE = {
  loading: "Loading your business",
  errorTitle: "We could not load your business",
  errorBody: "Nothing has changed. Check your connection and try again.",
  /** No clear answer. Sending the same thing again never adds it twice. */
  saveFailed: "We could not save that. Check your connection and try again.",
  businessGone: "You are no longer in that business, so nothing was changed.",
  gone: "That cost was deleted somewhere else, so nothing was changed.",
  /** The figures are held from an earlier read, as the last one failed. */
  outOfDate: "We could not get the latest figures, so these may be out of date.",
  openCost: "Opens the cost to change or delete",
  paymentGone: "That payment was deleted somewhere else, so nothing was changed.",
  openPayment: "Opens the payment to change or delete",
  allPayments: "Show all payments",
  fewerPayments: "Show fewer",
  dateGone: "That date was deleted somewhere else, so nothing was changed.",
  openDate: "Opens the date to change or delete",
  allDates: "See all dates",
  moneyInGone: "That money in was deleted somewhere else, so nothing was changed.",
  openMoneyIn: "Opens the money in to change or delete",
  /** To the page, and the control that opens the rest of its list. */
  seeMoneyIn: "See money in",
  allMoneyIn: "Show all money in",
  allMonths: "Show all months",
} as const;

/** Said once a save lands, so it is seen and read out. */
export const BUSINESS_SAVED = {
  "save-business": "Name saved",
  "add-cost": "Cost added",
  "update-cost": "Cost saved",
  "delete-cost": "Cost deleted",
  "add-payment": "Payment added",
  "update-payment": "Payment saved",
  "delete-payment": "Payment deleted",
  "repay-payments": "Marked as paid back",
  "save-balance": "Balance saved",
  "add-date": "Date added",
  "update-date": "Date saved",
  "delete-date": "Date deleted",
  "add-money-in": "Money in added",
  "update-money-in": "Money in saved",
  "delete-money-in": "Money in deleted",
  ...BUSINESS_PEOPLE_SAVED,
} as const;

/** In place of the above when the payment was saved and something went wrong with its receipt. */
export const BUSINESS_RECEIPT_CHECK = "Payment saved. Check its receipt.";

/** The server refused a change. The page has already reloaded by the time this shows. */
const BUSINESS_REFUSED =
  "That change could not be saved. The page now shows the latest details, so check them and try again.";
/**
 * An add whose first try was saved, or may still be on its way, when its answer was lost. Or there
 * is no room: `BUSINESS_COSTS_MAX` in the API contract.
 */
const BUSINESS_ADD_REFUSED =
  "This cost was not added. It may already be in your costs, so check there first. You can keep up to 500.";

/** The same for a payment: `BUSINESS_PAYMENTS_MAX`. */
const BUSINESS_ADD_PAYMENT_REFUSED =
  "This payment was not added. It may already be in your payments, so check there first. You can keep up to 2,000.";

/** The same for a deadline: `BUSINESS_DATES_MAX`. */
const BUSINESS_ADD_DATE_REFUSED =
  "This date was not added. It may already be in your dates, so check there first. You can keep up to 200.";

/** The same for money in: `BUSINESS_MONEY_IN_MAX`. */
const BUSINESS_ADD_MONEY_IN_REFUSED =
  "This money was not added. It may already be in your money in, so check there first. You can keep up to 2,000.";

/** Also said when it was marked the first time and the answer to that was lost. */
const BUSINESS_REPAY_REFUSED =
  "What is owed back had already changed, so this did not mark anything. The page now shows the latest, so check it first.";

const BUSINESS_ROLE_CHANGED =
  "Your part in this business has changed, so this was not saved. The page now shows the latest.";

export const businessRefusedLine = (intent: string | undefined, status?: number): string => {
  if (status === 403) {
    return BUSINESS_ROLE_CHANGED;
  }
  if (status !== 409 && status !== 422) {
    return BUSINESS_REFUSED;
  }
  if (intent === "add-cost") {
    return BUSINESS_ADD_REFUSED;
  }
  if (intent === "repay-payments") {
    return BUSINESS_REPAY_REFUSED;
  }
  if (intent === "add-date") {
    return BUSINESS_ADD_DATE_REFUSED;
  }
  if (intent === "add-money-in") {
    return BUSINESS_ADD_MONEY_IN_REFUSED;
  }
  if (intent === "add-payment") {
    return BUSINESS_ADD_PAYMENT_REFUSED;
  }
  return businessPeopleRefusedLine(intent) ?? BUSINESS_REFUSED;
};
