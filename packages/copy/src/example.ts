/**
 * The words of looking around with an example before making an account (owner, 24 December 2026),
 * read by web and the phone. The figures are in `@flump/example`, whose tests check that each
 * description here names the figures its example holds.
 */

import { formatCurrency } from "@flump/format";

/** The people a visitor can look around as, in the order both apps list them. */
export const EXAMPLE_IDS = ["renting", "mortgage"] as const;
export type ExampleId = (typeof EXAMPLE_IDS)[number];

interface ExampleWords {
  /** On its card and on the switch. */
  readonly name: string;
  /** Over the figures in the switch's details. */
  readonly heading: string;
  readonly description: string;
  /** What there is to look at. */
  readonly see: string;
}

export const EXAMPLE_WORDS: Readonly<Record<ExampleId, ExampleWords>> = {
  renting: {
    name: "Renting",
    heading: "Employed and renting",
    // Read as it is shown, so it is written in the currency in use (pounds with nobody signed in).
    get description() {
      return `Employed on a ${formatCurrency(30_000)} salary and paying ${formatCurrency(750)} a month in rent. Has ${formatCurrency(2000)} in savings, a ${formatCurrency(5000)} pension and ${formatCurrency(1000)} owed on a credit card.`;
    },
    see: "See a budget, savings and net worth.",
  },
  mortgage: {
    name: "Mortgage",
    heading: "Employed with a mortgage",
    // Read as it is shown, so it is written in the currency in use (pounds with nobody signed in).
    get description() {
      return `Employed on a ${formatCurrency(35_000)} salary with a ${formatCurrency(175_000)} home and ${formatCurrency(155_000)} left on the mortgage. Has savings, a pension, a credit card and a loan.`;
    },
    see: "See a home, a mortgage and a debt-free date.",
  },
};

/** The way in, under the sign-in buttons. */
export const EXAMPLE_ENTRY = {
  button: "Look around with an example",
  note: "No account needed. See the app filled in with example figures.",
} as const;

export const EXAMPLE_PICK = {
  title: "Pick an example",
  intro: "Each one fills Flump with made-up figures. You can switch to another at any time.",
  /** Web, where the page can be the first one somebody sees. */
  introWeb:
    "Each one fills Flump with made-up figures. You can switch to another at any time, and no account is needed.",
  /** Web. The card after the examples. */
  ownTitle: "Ready to use your own?",
  ownBody: "Start with ballpark figures. You can change them later.",
} as const;

/** The bar over every page while looking around. It cannot be closed. */
export const EXAMPLE_BAR = {
  title: "Example figures",
  note: "Nothing here is saved",
  createAccount: "Create account",
} as const;

export const EXAMPLE_SWITCH = {
  label: "Example shown",
  detailsNote: "Made-up figures",
  showDetails: "Show the details of this example",
  hideDetails: "Hide the details of this example",
} as const;

/** The lines of the switch's details. The figures come from the example itself. */
export const EXAMPLE_DETAILS = {
  salary: "Salary",
  takeHome: "Take-home pay",
  rent: "Rent",
  home: "Home estimate",
  mortgage: "Mortgage",
  savings: "Savings",
  pension: "Pension",
  card: "Credit card",
  cardAndLoan: "Card and loan",
  aYear: (amount: string) => `${amount} a year`,
  aMonth: (amount: string) => `${amount} a month`,
  owed: (amount: string) => `${amount} owed`,
} as const;

/** What opens in place of a form, and after anything else that would save. */
export const EXAMPLE_NOTICE = {
  title: "This is an example",
  message: "Changes to example figures are not saved. Create an account to add your own.",
  createAccount: EXAMPLE_BAR.createAccount,
  keepLooking: "Keep looking around",
} as const;

/** The made-up app shown as connected on Connect AI. */
export const EXAMPLE_AI_APP = "Example AI app";
