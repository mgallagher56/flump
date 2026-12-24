import type { HomeSectionKey } from "@flump/api-contract";
import { breathingRoomPhrase } from "@flump/finance-engine/home-cards";
import { BREATHING_ROOM_WORDS } from "./budgetShared.js";
import { addableEstimateFact, ESTIMATE_MISSING_PROMPT } from "./estimateMissing.js";

/** Each section card's name and the label over its figure, on web's Home and the phone's. */
export const HOME_CARD = {
  budget: { title: "Budget", label: "Spending each month" },
  debt: { title: "Cards and loans", label: "Debt-free date (estimate)" },
  savings: { title: "Savings", label: "Savings and investments" },
  pension: { title: "Pension", label: "Pension pots" },
  mortgage: { title: "Mortgage", label: "Mortgage balance" },
  tax: { title: "Self Assessment", label: "Tax due this tax year" },
} as const;

/** A section with a card on Home. */
export type HomeCardKey = keyof typeof HOME_CARD;

/** Shown in place of a card's figure while there is none, never £0. */
export const HOME_CARD_NOT_SET = "Not set";

/** Where a card's one link leads: its page, or the way to add what the card is missing. */
export type HomeCardLink = "open" | "add" | "addSalary" | "addSelfEmployed";

/** A card's one line of text and its one link. */
export interface HomeCardWords {
  line: string;
  link: { label: string; to: HomeCardLink };
}

const open = (label: string): HomeCardWords["link"] => ({ label, to: "open" });
const add = (label: string): HomeCardWords["link"] => ({ label, to: "add" });

/** "Breathing room: about 1.5 months". */
export const breathingRoomLine = (months: number): string =>
  `${BREATHING_ROOM_WORDS.label}: ${breathingRoomPhrase(months)}`;

/** The budget card's words. */
export function budgetCardWords(card: {
  known: boolean;
  spendingMissing?: boolean;
  monthsOfCover: number | null;
  notice: string | null;
}): HomeCardWords {
  if (card.spendingMissing) {
    return {
      line: "Add your spending to see what you spend each month.",
      link: add("Add your spending"),
    };
  }
  if (!card.known) {
    return card.notice === null
      ? {
          line: "Add your budget to see what you spend each month.",
          link: add("Add your budget"),
        }
      : { line: card.notice, link: open("Open budget") };
  }
  return {
    line:
      card.monthsOfCover === null
        ? "Bills and living costs in your budget."
        : breathingRoomLine(card.monthsOfCover),
    link: open("Open budget"),
  };
}

const DEBT_ESTIMATE =
  "This estimate assumes you pay each minimum and move a cleared debt's payment to the next";

/** The Cards and loans card's words. */
export function debtCardWords(card: {
  hasDebt: boolean;
  aprUnknown: boolean;
  hasDate: boolean;
  assumesRevertRate: boolean;
}): HomeCardWords {
  if (!card.hasDebt) {
    return {
      line: "Add a credit card or loan to see when it would be paid off.",
      link: add("Add a debt"),
    };
  }
  if (card.aprUnknown) {
    return {
      line: "Add the APR on each debt to see a debt-free date.",
      link: open("Add your rates"),
    };
  }
  const line = !card.hasDate
    ? "Not paid off at the minimum payments you have added."
    : card.assumesRevertRate
      ? `${DEBT_ESTIMATE}, with an assumed APR once a 0% deal ends.`
      : `${DEBT_ESTIMATE}.`;
  return { line, link: open("Open cards and loans") };
}

const BALANCE_WORDS = {
  savings: {
    known: {
      line: "Across your savings and investment accounts.",
      link: open("Open savings"),
    },
    unknown: {
      line: "Add a savings account to see your balance here.",
      link: add("Add a savings account"),
    },
  },
  pension: {
    known: { line: "Across the pension pots you have added.", link: open("Open pension") },
    unknown: { line: "Add a pension to see it here.", link: add("Add a pension") },
  },
  mortgage: {
    known: { line: "From your mortgage account.", link: open("Open mortgage") },
    unknown: {
      line: "Add your mortgage to see its balance here.",
      link: add("Add your mortgage"),
    },
  },
} as const satisfies Partial<Record<HomeCardKey, Record<"known" | "unknown", HomeCardWords>>>;

/** The words of a card that shows a saved balance. */
export const balanceCardWords = (key: keyof typeof BALANCE_WORDS, known: boolean): HomeCardWords =>
  BALANCE_WORDS[key][known ? "known" : "unknown"];

/** The Self Assessment card's words. */
export function taxCardWords(card: {
  known: boolean;
  notes: ReadonlyArray<string>;
  notice: string | null;
  missing: ReadonlyArray<string>;
  hasRecords: boolean;
}): HomeCardWords {
  const page = card.hasRecords ? open("Open tax records") : open("Add income");
  if (card.known) {
    return { line: ["Tax on income not taxed through PAYE.", ...card.notes].join(" "), link: page };
  }
  if (card.notice !== null) {
    return { line: card.notice, link: page };
  }
  const missing = addableEstimateFact(card.missing);
  if (missing === null) {
    return { line: "Shown once you add income not taxed through PAYE.", link: page };
  }
  const { prompt, actionLabel } = ESTIMATE_MISSING_PROMPT[missing];
  return {
    line: prompt,
    link: { label: actionLabel, to: missing === "annualSalary" ? "addSalary" : "addSelfEmployed" },
  };
}

/** "Choose what shows here": which sections Home shows, and their order. */
export const HOME_SECTIONS = {
  heading: "Your sections",
  choose: "Choose what shows here",
  rule: "Choose which sections show on your dashboard. Move a section up or down to change where it appears.",
  showing: "Showing",
  notShowing: "Not showing",
  resetOrder: "Reset to default order",
  orderReset: "Sections are back in the default order.",
  done: "Done",
  saveFailed: "We could not save that change. Your dashboard is unchanged. Try again.",
} as const;

/** What each section shows, in plain words, for the list that ticks them. */
export const HOME_SECTION: Record<HomeSectionKey, { label: string; description: string }> = {
  budget: { label: "Budget", description: "What you spend each month" },
  debt: { label: "Cards and loans", description: "What you owe and when it could be paid off" },
  savings: { label: "Savings", description: "What you have in savings and investments" },
  pension: { label: "Pension", description: "Your pension pots and what is paid in" },
  retirement: { label: "Retirement", description: "Your target and estimated yearly income" },
  mortgage: { label: "Mortgage", description: "What is left to pay on your mortgage" },
  tax: { label: "Self Assessment", description: "An estimate of tax on income outside PAYE" },
};

/** "Move Savings up", a move button's name. */
export const moveSectionLabel = (key: HomeSectionKey, offset: -1 | 1): string =>
  `Move ${HOME_SECTION[key].label} ${offset < 0 ? "up" : "down"}`;

/** "Savings moved to position 2 of 6.", said once a section has moved. */
export const sectionMoved = (key: HomeSectionKey, position: number, count: number): string =>
  `${HOME_SECTION[key].label} moved to position ${position} of ${count}.`;

/** Home with no card to draw: nothing has figures yet, or every section is hidden. */
export const HOME_NO_CARDS = {
  title: "Nothing to show yet",
  hidden: "Every section is hidden. Choose which ones to show.",
  hiddenOffline: "Every section is hidden.",
  setup: "Add an account or your budget. Each section appears here once it has your figures.",
  setupAccountsClosed: "Add your budget. Each section appears here once it has your figures.",
  addAccount: "Add an account",
  addBudget: "Add your budget",
} as const;

/** Phone. When the cards' facts cannot be read (the app and Flump out of step). */
export const HOME_CARDS_ERROR = "We could not show your sections";

/** Phone. In place of the Self Assessment card while its records are not read. */
export const HOME_TAX_NOT_READ = {
  failed: "We could not load your Self Assessment records",
  offline: "Self Assessment shows here again once you are back online.",
} as const;
