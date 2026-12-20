import { APP_NAME, TAGLINE } from "@flump/copy/brand";
import type { FeatureKey } from "./features.js";

/**
 * The intro for new users (Marc, 11 to 16 Dec 2026; design canvas "Flump intro for new users",
 * copy reviewed and signed by a Fable decider, 11 and 16 Dec 2026). A short tour of the five areas shown once before set-up, a
 * screen of switches for the sections not everyone needs, a first-visit intro for each of those
 * sections and a "How this page works" help on every page. Web and phone show the same words, so
 * the copy lives here with the keys the profile saves.
 */

/**
 * The optional sections the last tour screen and Settings switch on and off. Each is a key in the
 * profile's `enabledPages`: `tax` and `mortgage` are pages; `landlord` shows the buy to let parts
 * of Flump and `invoicing` shows Work log and invoicing.
 */
export const SECTION_SWITCH_KEYS = ["tax", "mortgage", "landlord", "invoicing"] as const;
export type SectionSwitchKey = (typeof SECTION_SWITCH_KEYS)[number];

/** The rollout area each switch belongs to: a switch whose area is not open yet is not offered. */
export const SECTION_SWITCH_AREA: Readonly<Record<SectionSwitchKey, FeatureKey>> = {
  tax: "selfAssessment",
  mortgage: "mortgage",
  landlord: "mortgage",
  invoicing: "workLog",
};

/**
 * The intros a person has seen, saved on the profile as `introsSeen` so web and phone agree:
 * `tour` is the tour before set-up; each section key is that section's first-visit intro.
 */
export const INTRO_KEYS = ["tour", ...SECTION_SWITCH_KEYS] as const;
export type IntroKey = (typeof INTRO_KEYS)[number];

export function isIntroKey(value: unknown): value is IntroKey {
  return typeof value === "string" && (INTRO_KEYS as ReadonlyArray<string>).includes(value);
}

/** One switch on the last tour screen and in Settings. */
export interface SectionSwitchCopy {
  readonly label: string;
  readonly description: string;
}

export const SECTION_SWITCH_COPY: Readonly<Record<SectionSwitchKey, SectionSwitchCopy>> = {
  tax: {
    label: "Self Assessment",
    description: "Records by tax year and an estimate of your bill. Flump does not file with HMRC.",
  },
  mortgage: {
    label: "Property and mortgage",
    description: "Your home's value, your mortgage and the equity between them.",
  },
  landlord: {
    label: "Landlord and buy to let",
    description: "Your rental properties and the gross yield of each.",
  },
  invoicing: {
    label: "Self-employed and business invoicing",
    description: "Create invoices for clients and log the work you do.",
  },
};

/** The tour's five area screens, in journey order. */
export const TOUR_AREA_KEYS = ["pay", "budget", "debt", "savings", "accounts"] as const;
export type TourAreaKey = (typeof TOUR_AREA_KEYS)[number];

/** The rollout area a tour screen shows: a screen whose area is not open yet is skipped. */
export const TOUR_AREA_FEATURE: Readonly<Record<TourAreaKey, FeatureKey>> = {
  pay: "pay",
  budget: "budget",
  debt: "debt",
  savings: "savings",
  accounts: "accountsList",
};

/** One tour area screen: area name, the note on the example, the heading and two short points. */
export interface TourAreaCopy {
  readonly area: string;
  /** The tip under the drawn arrow, or the toast, on the example picture. */
  readonly tip: string;
  readonly tipKind: "arrow" | "toast";
  readonly heading: string;
  readonly points: readonly [string, string];
}

export const TOUR_AREA_COPY: Readonly<Record<TourAreaKey, TourAreaCopy>> = {
  pay: {
    area: "Income",
    tip: "After tax, NI, pension and student loan",
    tipKind: "arrow",
    heading: "Know your take-home pay",
    points: [
      "Try a pay rise and see what you keep",
      "An estimate. Your payslip has the exact figure",
    ],
  },
  budget: {
    area: "Budget",
    tip: "Yours to save, spend or clear debt",
    tipKind: "arrow",
    heading: "Your month, added up",
    points: [
      "Breathing room: how long savings would cover essentials",
      "Rent or mortgage, it works the same",
    ],
  },
  debt: {
    area: "Debt and borrowing",
    tip: "Paid off by August 2030 (estimate)",
    tipKind: "toast",
    heading: "Choose what to pay off first",
    points: ["Highest rate or smallest balance: compare both", "See when each 0% deal ends"],
  },
  savings: {
    area: "Savings and retirement",
    tip: "Flump estimates how this could grow",
    tipKind: "arrow",
    heading: "Check retirement against your own target",
    points: ["Add every pension pot you have", "Contributions included, salary sacrifice too"],
  },
  accounts: {
    area: "Accounts",
    tip: "Monthly check-in: type in new balances",
    tipKind: "toast",
    heading: "Accounts add up to your net worth",
    points: ["A history builds with each check-in", "Home brings all five areas together"],
  },
};

export const TOUR_COPY = {
  skip: "Skip the intro",
  back: "Back",
  next: "Next",
  welcome: {
    heading: `Welcome to ${APP_NAME}`,
    tagline: TAGLINE,
    line: "Your money on one page. No bank login: you type the figures in.",
    chips: ["A few minutes to set up", "Ballpark figures are fine"],
    start: "Show me around",
  },
  switches: {
    heading: "Switch on what you need",
    line: "Each has a short intro when you first open it.",
    note: "Change these any time in Settings.",
    start: "Start setting up",
  },
  /** "Step 2 of 7": the screen counter read out by screen readers. */
  stepOf: (step: number, total: number) => `Step ${step} of ${total}`,
  /** The welcome chip that counts the areas open to the person ("Five areas"). */
  areaCount: (count: number) =>
    `${["No", "One", "Two", "Three", "Four", "Five"][count] ?? String(count)} ${count === 1 ? "area" : "areas"}`,
} as const;

/** A section's first-visit intro: a short heading and two points over an example. */
export interface SectionIntroCopy {
  readonly title: string;
  readonly heading: string;
  readonly points: readonly [string, string];
  readonly action: string;
}

export const SECTION_INTRO_COPY: Readonly<Record<SectionSwitchKey, SectionIntroCopy>> = {
  tax: {
    title: "New to you: Self Assessment",
    heading: "Records ready for your tax return",
    points: ["Receipts kept with each record", "You file with HMRC. Flump does not"],
    action: "Add a record",
  },
  mortgage: {
    title: "New to you: Property and mortgage",
    heading: "Your home and mortgage in one place",
    points: ["See your equity month by month", "See what an overpayment would change"],
    action: "Add a mortgage",
  },
  landlord: {
    title: "New to you: Landlord and buy to let",
    heading: "Your buy to let properties",
    points: ["Gross yield for each property", "Add rent once, in Self Assessment"],
    action: "Add a buy to let mortgage",
  },
  invoicing: {
    title: "New to you: Work log and invoicing",
    heading: "Log work, then invoice it",
    points: ["Turn logged hours into an invoice", "Flump does not send invoices. You do"],
    action: "Log work",
  },
};

export const SECTION_INTRO_CLOSE = "Close";

/** The pages with a "How this page works" help. */
export const PAGE_HELP_KEYS = [
  "home",
  "pay",
  "budget",
  "debt",
  "savings",
  "pension",
  "retirement",
  "accounts",
  "mortgage",
  "tax",
  "invoicing",
] as const;
export type PageHelpKey = (typeof PAGE_HELP_KEYS)[number];

export interface PageHelpCopy {
  readonly heading: string;
  readonly points: ReadonlyArray<string>;
}

export const PAGE_HELP_BUTTON = "How this page works";
export const PAGE_HELP_NOTE = "Open this again from the info button at the top of this page.";

export const PAGE_HELP_COPY: Readonly<Record<PageHelpKey, PageHelpCopy>> = {
  home: {
    heading: "How Home works",
    points: [
      "Every area you use, on one page",
      "Your net worth comes from your accounts",
      "Do a monthly check-in to keep it current",
    ],
  },
  pay: {
    heading: "How Income works",
    points: [
      "Add your salary and pension to see take-home pay",
      "Try a pay change to see what you would keep",
      "An estimate. Your payslip has the exact figure",
    ],
  },
  budget: {
    heading: "How Budget works",
    points: [
      "Add your income and regular costs",
      "Ballpark figures are fine to start",
      "Breathing room: how long savings would cover essentials",
    ],
  },
  debt: {
    heading: "How Cards and loans works",
    points: [
      "Add each card and loan with its rate",
      "Compare paying the highest rate or smallest balance first",
      "See when each 0% deal ends",
    ],
  },
  savings: {
    heading: "How Savings works",
    points: [
      "Add each savings account with its rate (AER)",
      "Set goals for things you are saving for",
      "Flump estimates how your savings could grow",
    ],
  },
  pension: {
    heading: "How Pension works",
    points: [
      "Add every pension pot you have",
      "Contributions included, salary sacrifice too",
      "See what a contribution change does to take-home pay",
    ],
  },
  retirement: {
    heading: "How Retirement works",
    points: [
      "Set your yearly target: spending after tax",
      "See your pots and State Pension against it",
      "Lower, middle and higher growth, which you can change",
    ],
  },
  accounts: {
    heading: "How Accounts works",
    points: [
      "Everything you have and owe adds up to your net worth",
      "Type in new balances at each monthly check-in",
      "A history builds with each check-in",
    ],
  },
  mortgage: {
    heading: "How Mortgage works",
    points: [
      "Your home's value, your mortgage and the equity between them",
      "See when your fixed rate ends",
      "See what an overpayment would change",
    ],
  },
  tax: {
    heading: "How Self Assessment works",
    points: [
      "Add income and costs as records, by tax year",
      "Keep receipts with each record",
      "An estimate of your bill. You file with HMRC. Flump does not",
    ],
  },
  invoicing: {
    heading: "How Work log and invoicing works",
    points: [
      "Log the work you do for each client",
      "Turn logged work into an invoice",
      "Flump does not send invoices. You do",
    ],
  },
};
