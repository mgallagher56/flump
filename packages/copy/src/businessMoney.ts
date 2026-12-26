/**
 * The words for a business's dates, money in and bank balance (owner, 25 December 2026), for the
 * web pages and the phone screens, so one edit here changes both. The rules are those of
 * `business.ts`. A deadline is always typed by the person: nothing here says when one falls.
 */

import type {
  BusinessDateInput,
  BusinessMoneyInInput,
  BusinessMonth,
} from "@flump/finance-engine/business-money";
import { formatMonthYear } from "@flump/format";
import { BUSINESS_ADD } from "./spaces.js";

export const BUSINESS_DATES = {
  title: "Dates",
  /** The browser tab's title. */
  tab: "Business dates",
  description: "Keep the dates your business has to meet in one place.",
  add: BUSINESS_ADD.date,
  passedTitle: "Not marked as done",
  passedDescription: "The day has passed for these.",
  aheadTitle: "Coming up",
  doneTitle: "Done",
  noneTitle: "No dates coming up",
  noneDescription: "Add a deadline, a renewal or anything else your business has to do by a day.",
  markDone: "Mark as done",
  startersTitle: "Common dates for a company",
  startersDescription:
    "Not every company has all of these. Check which ones apply to yours and when they are due.",
  startersAdd: "Add",
  opensInNewTab: "(opens in a new tab)",
} as const;

export interface BusinessDateStarter {
  name: string;
  repeats: BusinessDateInput["repeats"];
  about: string;
  link?: { label: string; url: string };
}

/** Every link was opened on 25 December 2026. */
export const BUSINESS_DATE_STARTERS: ReadonlyArray<BusinessDateStarter> = [
  {
    name: "Confirmation statement",
    repeats: "yearly",
    about: "Checks that the details Companies House holds are right.",
    link: {
      label: "Confirmation statements on GOV.UK",
      url: "https://www.gov.uk/file-your-confirmation-statement-with-companies-house",
    },
  },
  {
    name: "Annual accounts",
    repeats: "yearly",
    about:
      "Sent to Companies House each year. The first ones have a different date from later ones.",
    link: { label: "Annual accounts on GOV.UK", url: "https://www.gov.uk/annual-accounts" },
  },
  {
    name: "Company Tax Return",
    repeats: "yearly",
    about: "Sent to HMRC. Corporation Tax itself is due on a different day.",
    link: {
      label: "What GOV.UK says about filing a Company Tax Return",
      url: "https://www.gov.uk/company-tax-returns",
    },
  },
  {
    name: "Corporation Tax payment",
    repeats: "yearly",
    about: "Paid to HMRC.",
    link: { label: "Corporation Tax on GOV.UK", url: "https://www.gov.uk/pay-corporation-tax" },
  },
  {
    name: "VAT Return",
    repeats: "quarterly",
    about: "For a business that is registered for VAT.",
    link: { label: "VAT Returns on GOV.UK", url: "https://www.gov.uk/submit-vat-return" },
  },
  {
    name: "PAYE payment",
    repeats: "monthly",
    about: "For a business that runs a payroll.",
    link: { label: "Paying PAYE on GOV.UK", url: "https://www.gov.uk/pay-paye-tax" },
  },
  {
    name: "Data protection fee",
    repeats: "yearly",
    about: "Paid to the Information Commissioner's Office by many who use personal data.",
    link: {
      label: "The data protection fee on GOV.UK",
      url: "https://www.gov.uk/data-protection-register-notify-ico-personal-data",
    },
  },
  { name: "Insurance renewal", repeats: "yearly", about: "The day a policy ends or renews." },
  { name: "Domain renewal", repeats: "yearly", about: "The day your web address runs out." },
];

/** The common dates that are not in the list yet, by name. */
export const businessStartersLeft = (
  dates: ReadonlyArray<{ name: string }>,
): Array<BusinessDateStarter> => {
  const names = new Set(dates.map((d) => d.name.trim().toLowerCase()));
  return BUSINESS_DATE_STARTERS.filter((s) => !names.has(s.name.toLowerCase()));
};

export const BUSINESS_REPEATS: Record<BusinessDateInput["repeats"], string> = {
  never: "Does not repeat",
  monthly: "Every month",
  quarterly: "Every 3 months",
  yearly: "Every year",
};

/** "Due 4 Jan 2028, every year. Last done 22 Dec 2026." */
export function businessDateLine(
  item: BusinessDateInput,
  today: string,
  date: (date: string) => string,
): string {
  const { dueOn, repeats, doneOn } = item;
  if (repeats === "never") {
    return doneOn ? `Done ${date(doneOn)}` : `${dueOn < today ? "Was due" : "Due"} ${date(dueOn)}`;
  }
  const due = `${dueOn < today ? "Was due" : "Due"} ${date(dueOn)}, ${BUSINESS_REPEATS[repeats].toLowerCase()}`;
  return doneOn ? `${due}. Last done ${date(doneOn)}` : due;
}

/** The button beside a deadline, as it is read out: its own words first, then which deadline. */
export const markBusinessDateDoneLabel = (name: string) => `${BUSINESS_DATES.markDone}: ${name}`;
export const addBusinessStarterLabel = (name: string) => `Add ${name}`;

export const BUSINESS_DATE_FORM = {
  addTitle: "Add a date",
  editTitle: "Edit date",
  name: "What is due?",
  nameMissing: "Enter what is due.",
  dueOn: "Date it is due",
  dueOnMissing: "Enter the full date it is due.",
  repeats: "Does it repeat?",
  doneOn: "Date it was done",
  doneOnHint: "Leave it empty if it still has to be done.",
  delete: "Delete date",
  deleteDescription: "It goes for good.",
} as const;

export const BUSINESS_DONE_FORM = {
  title: "Mark as done",
  doneOn: "Date it was done",
  doneOnMissing: "Enter the full date it was done.",
  doneOnAhead: "Enter today's date or an earlier one.",
  next: "Next date it is due",
  nextHint: "Flump has moved it on from the last one. Change it if the real date is different.",
  nextMissing: "Enter the full date it is next due.",
  save: "Mark as done",
} as const;

/** The next day a deadline falls has to be after the one just done. */
export const businessNextTooSoon = (due: string) => `Enter a date after ${due}.`;

export const BUSINESS_MONEY = {
  title: "Money in",
  /** The browser tab's title. */
  tab: "Business money in",
  description: "See what has come into the business and how it compares with what was paid.",
  add: BUSINESS_ADD.moneyIn,
  allTitle: "All money in",
  noneTitle: "No money in yet",
  noneDescription:
    "Add what the business has been paid, or money its owners or directors have put in.",
  monthsTitle: "Month by month",
  monthsDescription:
    "What came in next to the business's part of every payment, whoever paid. Money its owners or directors put in is shown but not counted as coming in.",
  moreIn: "more in than out",
  moreOut: "more out than in",
  same: "the same in and out",
} as const;

export const BUSINESS_MONEY_KIND: Record<BusinessMoneyInInput["kind"], string> = {
  sales: "Sales",
  owner: "Put in by an owner or director",
  other: "Something else",
};

/** "5 Dec 2026, sales". */
export const businessMoneyInLine = (
  item: Pick<BusinessMoneyInInput, "receivedOn" | "kind">,
  date: (date: string) => string,
): string =>
  item.kind === "other"
    ? date(item.receivedOn)
    : `${date(item.receivedOn)}, ${BUSINESS_MONEY_KIND[item.kind].toLowerCase()}`;

/** "December 2026" for "2026-12". */
export const businessMonthName = (month: string): string =>
  formatMonthYear(`${month}-01`, { month: "long" });

/** "£30.30 in and £112.60 out", then what its owners or directors put in. */
export const businessMonthSums = (
  month: Omit<BusinessMonth, "month">,
  money: (amount: number) => string,
): string =>
  `${money(month.earned)} in and ${money(month.paid)} out${
    month.putIn > 0 ? `, with ${money(month.putIn)} put in by its owners or directors` : ""
  }`;

/** What the difference between the two sums is. */
export const businessMonthWord = ({ earned, paid }: Omit<BusinessMonth, "month">): string => {
  if (earned === paid) {
    return BUSINESS_MONEY.same;
  }
  return earned > paid ? BUSINESS_MONEY.moreIn : BUSINESS_MONEY.moreOut;
};

export const BUSINESS_MONEY_FORM = {
  addTitle: "Add money in",
  editTitle: "Edit money in",
  name: "What was it for?",
  nameMissing: "Enter what it was for.",
  amount: "Amount",
  amountMissing: "Enter an amount above zero, such as 12.50.",
  receivedOn: "Date it came in",
  receivedOnMissing: "Enter the full date it came in.",
  kind: "What kind of money is it?",
  delete: "Delete money in",
  deleteDescription: "It goes for good.",
} as const;

export const BUSINESS_BALANCE = {
  title: "In the bank",
  description:
    "Worked out from the balance you typed and what has come in and gone out since that day.",
  add: "Add bank balance",
  update: "Update balance",
  noneDescription:
    "Type what is in the business's bank account to see how many months of regular costs it covers.",
  today: "Balance today",
  covered: "Regular costs it covers",
  coveredExplain:
    "If no more money came in and the regular costs stayed the same. A cost that is only partly for the business counts in full.",
} as const;

/** "You typed £1,000.00 for 1 Dec 2026". */
export const businessBalanceTyped = (money: string, date: string) =>
  `You typed ${money} for ${date}`;

/** "7.5 months", "1 month". */
export const businessMonthsLine = (months: number) =>
  `${months.toLocaleString("en-GB")} ${months === 1 ? "month" : "months"}`;

export const BUSINESS_BALANCE_FORM = {
  addTitle: "Add bank balance",
  editTitle: "Update balance",
  amount: "Balance",
  amountHint: "If the account is overdrawn, start with a minus sign.",
  amountMissing: "Enter the balance.",
  date: "At the end of",
  dateHint: "Money in and payments dated after this day are added and taken off.",
  dateMissing: "Enter the full date of the balance.",
  dateAhead: "Enter today's date or an earlier one.",
  remove: "Remove balance",
} as const;
