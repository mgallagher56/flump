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
    description:
      "Records by tax year and an estimate of your bill, to fill in your return with HMRC yourself.",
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

/**
 * The tour screens that differ outside the UK, where take-home pay is typed and the pension and
 * retirement pages are closed. The others read the same everywhere.
 */
const TOUR_AREA_COPY_OUTSIDE_UK: Partial<Readonly<Record<TourAreaKey, TourAreaCopy>>> = {
  pay: {
    area: "Income",
    tip: "The figure your budget starts from",
    tipKind: "arrow",
    heading: "Your take-home pay, ready to plan with",
    points: ["Type in what reaches your bank each month", "Your budget uses the same figure"],
  },
  savings: {
    area: "Savings",
    tip: "Flump estimates how this could grow",
    tipKind: "arrow",
    heading: "See how your savings could grow",
    points: ["Add every savings account you have", "Set a goal and see how long it could take"],
  },
};

/** A tour screen's words for this person (`ukRules`: their country uses UK rules). */
export const tourAreaCopy = (area: TourAreaKey, ukRules: boolean): TourAreaCopy =>
  (ukRules ? undefined : TOUR_AREA_COPY_OUTSIDE_UK[area]) ?? TOUR_AREA_COPY[area];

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
    points: ["Receipts kept with each record", "Fill in your return with HMRC yourself"],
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
    points: ["Turn logged hours into an invoice", "Print it or save it as a PDF to send"],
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
  // Rewritten with Marc page by page, 20 Dec 2026: three points (what you see, what you can do,
  // at most one caveat), say what Flump helps you do rather than what it does not, and no estimate
  // caveats here because the cards carry their own.
  home: {
    heading: "How Home works",
    points: [
      "See your net worth and every area you use at a glance",
      "Open any card for more, like your net worth history",
      "Your check-in reminder appears here when it's due",
    ],
  },
  pay: {
    heading: "How Income works",
    points: [
      "See your take-home pay after tax, National Insurance, pension and student loan",
      "Try an increase or decrease to see how your take-home pay would change",
      "Self-employed or a landlord? Self Assessment estimates your tax bill",
    ],
  },
  budget: {
    heading: "How Budget works",
    points: [
      "See what comes in, what goes out and what's left over",
      "Open a category to see where your money goes",
      "Breathing room shows how long your savings would cover essentials",
    ],
  },
  debt: {
    heading: "How Cards and loans works",
    points: [
      "See what you owe on each card and loan, and when it could be paid off",
      "Compare paying the highest rate or smallest balance first",
      "See when each 0% deal ends",
    ],
  },
  savings: {
    heading: "How Savings works",
    points: [
      "See your balances, what you save each month and the interest you could earn",
      "Set goals for things you're saving for",
      "See how your savings could grow, with interest included",
    ],
  },
  pension: {
    heading: "How Pension works",
    points: [
      "See every pension pot you have and what it's worth",
      "See what you and your employer pay in each month",
      "Try a contribution change to see how it affects your take-home pay",
    ],
  },
  retirement: {
    heading: "How Retirement works",
    points: [
      "Set how much you'd like to spend each year in retirement",
      "See whether your pots and State Pension could cover it",
      "Compare lower, middle and higher growth, and change the rates",
    ],
  },
  accounts: {
    heading: "How Accounts works",
    points: [
      "See everything you have and owe, and your net worth",
      "Update your balances at each monthly check-in",
      "See how your net worth changes over time",
    ],
  },
  mortgage: {
    heading: "How Mortgage works",
    points: [
      "See your home's value, your mortgage and the equity between them",
      "See when your fixed rate ends and when you could be mortgage free",
      "Compare overpaying your mortgage with saving the money instead",
    ],
  },
  tax: {
    heading: "How Self Assessment works",
    points: [
      "Add income and costs as records, by tax year, with receipts",
      "See an estimate of your tax bill and when it's due",
      "Use your saved figures to fill in your return with HMRC yourself",
    ],
  },
  invoicing: {
    heading: "How Work log and invoicing works",
    points: [
      "Log the hours you work for each client",
      "Turn logged work into an invoice",
      "Print it or save it as a PDF, ready to send to your client",
    ],
  },
};

/** The page help that differs outside the UK: take-home pay is typed, never worked out. */
const PAGE_HELP_COPY_OUTSIDE_UK: Partial<Readonly<Record<PageHelpKey, PageHelpCopy>>> = {
  pay: {
    heading: "How Income works",
    points: [
      "Enter your monthly take-home pay in Profile",
      "Your budget uses it as your income",
      "Change it whenever your pay changes",
    ],
  },
};

/** A page's help for this person (`ukRules`: their country uses UK rules). */
export const pageHelpCopy = (page: PageHelpKey, ukRules: boolean): PageHelpCopy =>
  (ukRules ? undefined : PAGE_HELP_COPY_OUTSIDE_UK[page]) ?? PAGE_HELP_COPY[page];
