/**
 * Setup's words (E12 S15, plan 9.10i), read by web's onboarding and the phone's setup screens, so
 * an edit here changes both. Words only one app shows say "Web." or "Phone." on their line. The
 * two differ on purpose where web says "in this browser tab" and the phone says "on this phone".
 */
import type { SetupPickKey } from "@flump/api-contract";
import type { HousingStatus, SetupReason, StepId } from "@flump/finance-engine/onboarding";
import { thisDevice } from "./device.js";

export { HOME_EQUITY } from "./homeEquity.js";
export { HOUSING_OPTIONS } from "./pay.js";

const withAnd = (names: ReadonlyArray<string>): string =>
  names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : (names[0] ?? "");

/** Each step's one name: in the stepper, beside the picture, on the step and on the review. */
export const STEP_LABELS: Record<StepId, string> = {
  income: "Income",
  housing: "Housing",
  savings: "Savings",
  review: "Your Flump",
};

/**
 * Set-up's one question, asked after the welcome (mock-ups approved by Marc, 22 Dec 2026). The
 * answers are never saved, only which switches they turn on.
 */
export const SETUP_QUESTION = {
  heading: "What would you like Flump to help with?",
  line: "Pick any that fit. You can change these any time.",
  /** The pages everyone has, by name; with none open yet there is nothing to say. */
  always: (pages: ReadonlyArray<string>) =>
    pages.length > 0
      ? `You always have the ${withAnd(pages)} ${pages.length > 1 ? "pages" : "page"} too.`
      : "",
  skip: "Skip",
  figuresFirst: "Set up my figures first",
  goStraightTo: (area: string) => `Go straight to ${area}`,
} as const;

export const SETUP_PICK_LABELS: Readonly<Record<SetupPickKey, string>> = {
  debt: "Cards and loans",
  mortgage: "Home and mortgage",
  pension: "Pension and retirement",
  selfEmployed: "Working for myself",
  renting: "Renting out a property",
  splitCosts: "Splitting costs with others",
};

/** The last step (mock-ups approved by Marc, 22 Dec 2026). */
export const SETUP_REVIEW = {
  line: "Check your figures and what shows in your menu.",
  switchesTitle: "What you use",
  always: SETUP_QUESTION.always,
  more: "There is more to add in Settings, under What you use.",
} as const;

/** Why an area is on, under its switch on the last step. */
export const SETUP_REASONS: Readonly<Record<SetupReason, string>> = {
  picked: "You picked this.",
  owes: "On because you added what you owe.",
  pension: "On because you added a pension.",
  mortgage: "On because you said you have a mortgage.",
  home: "On because you said you own your home.",
  selfEmployed: "On because you said you are self-employed.",
  rents: "On because you have rental income.",
};

export const HEADER = {
  title: "Set up Flump",
  lead: "Add what you know. You can change your details later.",
  saveAndExit: "Save and exit",
  saving: "Saving…",
} as const;

/** The stepper's name (`Stepper label`) and the art panel's count. */
export const STEPPER = {
  label: "Setup progress",
  stepOf: (step: number, total: number) => `Step ${step} of ${total}`,
  skipped: "Skipped",
  done: "Done",
  current: "Current step",
} as const;

export const STEP_ACTIONS = {
  back: "Back",
  next: "Next",
  skip: "Skip this step",
} as const;

export const LIVE_SUMMARY = {
  estimateLabel: "Monthly take-home pay (estimate)",
  typedLabel: "Monthly take-home pay",
  notSet: "Not set",
  regionAssumption: "Uses England, Wales and Northern Ireland rates.",
} as const;

/** Phone. The stub at the foot of each set-up step: what the answers come to. */
export const SETUP_TOTAL = {
  estimated: "Estimated",
  notSet: "Not set",
  takeHome: "Monthly take-home pay",
  keep: "You keep",
  tax: "Tax and National Insurance",
  studentLoan: "Student loan",
  pension: "Pension",
  leftOver: "Left over each month",
  short: "Short each month",
  shortLine: (comesIn: string, goesOut: string) => `${comesIn} comes in and ${goesOut} goes out.`,
  rent: "Rent",
  mortgage: "Mortgage",
  household: "Household",
  other: "Other",
  left: "Left over",
  netWorth: "Net worth",
  have: "What you have",
  owe: "What you owe",
  /** Under the net worth, which counts the home given on Housing. */
  homeCounted: (equity: string, mortgage: boolean) =>
    `Includes ${equity} for your home${mortgage ? ", after its mortgage" : ""}.`,
  /** Under the net worth while a home's value is given but its mortgage is not. */
  mortgageMissing: "Your mortgage is not taken off yet. Add what is left to pay on Housing.",
} as const;

/** Phone. The heading of each step's sheet, and of its groups. */
export const SETUP_SHEET = {
  income: "Your pay",
  housing: "Your month",
  savings: "Your balances",
  review: "Your figures",
  comesIn: "Comes in",
  aYear: "a year",
  aMonth: "a month",
} as const;

export const INCOME = {
  /** Outside the UK, where take-home pay is typed. */
  descriptionOutsideUk:
    "Your budget starts from your take-home pay. Leave out anything you would rather add later.",
  description:
    "We work out your take-home pay from your income. Leave out anything you would rather add later.",
  ageLabel: "Your age",
  agePlaceholder: "For example, 32",
  employmentLegend: "How you earn",
  grossLabel: "Yearly salary before tax",
  takeHomeLabel: "Monthly take-home pay",
  takeHomePlaceholder: "For example, 2,900",
  regionLabel: "Where do you pay tax?",
  regionPlaceholder: "Choose where you pay tax",
  regionHint: "Scotland has its own income tax rates, so this changes your take-home pay.",
  studentLoanLabel: "Student loan plan",
  missingGross: "Enter your yearly salary before tax",
  missingTakeHome: "Enter your monthly take-home pay",
  missingRegion: "Choose where you pay tax",
} as const;

/** Label and line, in web's order. */
export const EMPLOYMENT_OPTIONS = [
  { value: "employed", label: "Employed", description: "Paid through PAYE" },
  {
    value: "self-employed",
    label: "Self-employed",
    description: "You pay tax through Self Assessment",
  },
] as const;

/** The same answers without how the UK collects the tax. */
export const EMPLOYMENT_OPTIONS_OUTSIDE_UK = [
  { value: "employed", label: "Employed", description: "Paid by an employer" },
  { value: "self-employed", label: "Self-employed", description: "You work for yourself" },
] as const;

export const REGION_OPTIONS = [
  { value: "ENGLAND", label: "England" },
  { value: "WALES", label: "Wales" },
  { value: "SCOTLAND", label: "Scotland" },
  { value: "NORTHERN_IRELAND", label: "Northern Ireland" },
] as const;

export const STUDENT_LOAN_OPTIONS = [
  { value: "NONE", label: "None" },
  { value: "PLAN_1", label: "Plan 1" },
  { value: "PLAN_2", label: "Plan 2" },
  { value: "PLAN_4", label: "Plan 4 (Scotland)" },
  { value: "PLAN_5", label: "Plan 5" },
  { value: "POSTGRAD", label: "Postgraduate loan" },
] as const;

export const HOUSING = {
  description: "Your regular costs show what is left over each month and your breathing room.",
  legend: "Your housing",
  costPlaceholder: "For example, 900",
  homeValueLabel: "What your home is worth",
  homeValuePlaceholder: "For example, 300,000",
  mortgageLabel: "Mortgage left to pay",
  mortgagePlaceholder: "For example, 200,000",
  otherLabel: "Other monthly spending",
  otherHint:
    "Bills, food, travel, subscriptions. A ballpark figure is fine. You can split it into budget categories later.",
  otherPlaceholder: "For example, 1,100",
} as const;

/** The monthly amount's label for each answer that has one. */
export const COST_FIELD: Partial<Record<HousingStatus, { label: string; hint: string }>> = {
  renting: {
    label: "Monthly rent",
    hint: "The whole rent for your home. If you share it, you can set your share in your budget.",
  },
  mortgage: {
    label: "Monthly mortgage payment",
    hint: "What you pay. Your own share if you split it.",
  },
  living_with_family: {
    label: "What you pay each month (optional)",
    hint: "You can add what you pay towards the household, if anything.",
  },
};

export const SAVINGS = {
  description:
    "Ballpark balances are enough to work out your net worth. Leave a box empty if you do not know the figure.",
  cashLabel: "Total savings",
  cashPlaceholder: "For example, 5,000",
  potLabel: "Pension pot",
  potPlaceholder: "For example, 15,000",
  percentLabel: "Your pension contribution",
  percentHint: "% of pay before tax. Enter 0 if you do not pay into one.",
  /** Read out for the phone's field, whose "%" is drawn beside it. */
  percentSpoken: "Your pension contribution, percentage of pay before tax",
  percentPlaceholder: "For example, 5",
  debtLabel: "Owed on credit cards and loans",
  debtHint: "Do not include a mortgage. Enter 0 if you owe nothing on cards or loans.",
  debtPlaceholder: "For example, 2,000",
} as const;

const FINISH_LABEL = "Finish and open Home";

/** With "on this phone" for "in this browser tab". */
export const REVIEW = {
  edit: "Edit",
  editGroup: (title: string) => `Edit ${title}`,
  nothingAdded: "Nothing added yet.",
  skipped: "Skipped",
  missingLine: (missing: string) => `${missing} to finish setting up.`,
  editIncome: "Go to Income",
  finish: FINISH_LABEL,
  saving: "Saving…",
  savedNotes: {
    partial: `Some of your details are saved. Select "${FINISH_LABEL}" again to save the rest.`,
    /** Web. */
    webUnconfirmed: `We could not confirm your details were saved. They are still in this browser tab. Select "${FINISH_LABEL}" again.`,
    get unconfirmed() {
      return `We could not confirm your details were saved. They are still on ${thisDevice()}. Select "${FINISH_LABEL}" again.`;
    },
  },
  aMonth: (amount: string) => `${amount} a month`,
} as const;

/** The review's row labels. */
export const REVIEW_ROWS = {
  gross: "Yearly salary before tax",
  takeHome: "Monthly take-home pay",
  employment: "How you earn",
  region: "Where you pay tax",
  age: "Age",
  studentLoan: "Student loan plan",
  housing: "Housing",
  homeValue: "What your home is worth",
  mortgage: "Mortgage left to pay",
  other: "Other monthly spending",
  cash: "Total savings",
  pot: "Pension pot",
  percent: "Pension contribution",
  debt: "Owed on credit cards and loans",
} as const;

/** Phone. The review's one line for each step: the answers given, in a few words each. */
export const REVIEW_LINES = {
  salary: (amount: string) => `${amount} a year`,
  takeHome: (amount: string) => `${amount} a month`,
  age: (age: number) => `age ${age}`,
  studentLoan: (plan: string) => `student loan: ${plan}`,
  homeWorth: (amount: string) => `home worth ${amount}`,
  mortgageLeft: (amount: string) => `${amount} left on the mortgage`,
  payment: (amount: string) => `${amount} a month`,
  other: (amount: string) => `${amount} other spending`,
  saved: (amount: string) => `${amount} saved`,
  pot: (amount: string) => `${amount} in pensions`,
  contribution: (percent: string) => `${percent} pension contribution`,
  owed: (amount: string) => `${amount} owed`,
} as const;

/** The review's housing amount label, per answer. */
export const REVIEW_HOUSING_COST: Partial<Record<HousingStatus, string>> = {
  renting: "Monthly rent",
  mortgage: "Monthly mortgage payment",
  living_with_family: "What you pay each month",
};

/** What a failed Finish or Save and exit says. */
export const SAVE_ERRORS = {
  get finish() {
    return `We could not save your details. They are still on ${thisDevice()}. Check your connection and try again.`;
  },
  partial:
    "We saved some of your details, but not all. Check your connection, then finish again to save the rest.",
  get saveAndExit() {
    return `We could not save your details. They are still on ${thisDevice()}. Check your connection and try again.`;
  },
  /** Web. */
  webFinish:
    "We could not save your details. They are still in this browser tab. Check your connection and try again.",
  /** Web. */
  webSaveAndExit:
    "We could not save your details. They are still in this browser tab. Check your connection and try again.",
  /** The toast after Finish. */
  saved: "Details saved",
} as const;

/** Phone: setup needs a connection, and a setup screen that could not load. */
export const ONBOARDING_APP = {
  offline: "Setting up Flump needs a connection. Try again once you are back online.",
  loadErrorHeading: "We could not open setup",
  loading: "Loading setup",
} as const;
