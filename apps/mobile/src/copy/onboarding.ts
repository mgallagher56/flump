/**
 * Setup's words (E12 S15, plan 9.10i), copied from web's onboarding (`OnboardingFlow`,
 * `OnboardingHeader`, `StepFrame`, `IncomeStep`, `HousingStep`, `SavingsDebtStep`,
 * `LiveSummaryBar`, `FinishSummary`, `useFinishOnboarding`, `draft.ts`), the Home setup checklist
 * (`SetupChecklist`), `HomeEquityLine` and the Budget setup wizard's first steps
 * (`BudgetSetupWizard`), so both apps say the same. Web's `onboardingCopyParity.test.tsx` pins each
 * one to web's own.
 *
 * Deliberate differences, each pinned by the parity test: "in this browser tab" reads "on this
 * phone", and web's "dashboard" is the app's Home. Step titles, region names and the student loan
 * plans come from the engine (`STEP_LABELS`, `STEPPER_LABELS`) or are listed here as web lists them.
 */
import type { HousingStatus } from "@flump/finance-engine/onboarding";
import { thisDevice } from "./device";

/** Web's `OnboardingHeader`. */
export const HEADER = {
  title: "Set up Flump",
  lead: "Add what you know. You can change your details later.",
  saveAndExit: "Save and exit",
  saving: "Saving…",
} as const;

/** Web's stepper name (`Stepper label`) and the art panel's count. */
export const STEPPER = {
  label: "Setup progress",
  stepOf: (step: number, total: number) => `Step ${step} of ${total}`,
  skipped: "Skipped",
  done: "Done",
  current: "Current step",
} as const;

/** Web's `StepFrame`. */
export const STEP_ACTIONS = {
  back: "Back",
  next: "Next",
  skip: "Skip this step",
} as const;

/** Web's `LiveSummaryBar` and `REGION_ASSUMPTION_LABEL`. */
export const LIVE_SUMMARY = {
  estimateLabel: "Monthly take-home pay (estimate)",
  typedLabel: "Monthly take-home pay",
  notSet: "Not set",
  regionAssumption: "Uses England, Wales and Northern Ireland rates.",
} as const;

/** Web's `IncomeStep`. */
export const INCOME = {
  /** Web's outside the UK, where take-home pay is typed. */
  descriptionOutsideUk:
    "Your budget starts from your take-home pay. Leave out anything you would rather add later.",
  description:
    "We work out your take-home pay from your income. Leave out anything you would rather add later.",
  ageLabel: "Your age",
  agePlaceholder: "For example, 32",
  employmentLegend: "How you earn",
  incomeModeLegend: "How to enter your income",
  grossLabel: "Yearly salary before tax",
  grossPlaceholder: "For example, 45,000",
  examplesLabel: "Example salaries",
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

/** Web's `EMPLOYMENT_OPTIONS`: label and line, in web's order. */
export const EMPLOYMENT_OPTIONS = [
  { value: "employed", label: "Employed", description: "Paid through PAYE" },
  {
    value: "self-employed",
    label: "Self-employed",
    description: "You pay tax through Self Assessment",
  },
] as const;

/** Web's `EMPLOYMENT_OPTIONS_OUTSIDE_UK`: the same answers without how the UK collects the tax. */
export const EMPLOYMENT_OPTIONS_OUTSIDE_UK = [
  { value: "employed", label: "Employed", description: "Paid by an employer" },
  { value: "self-employed", label: "Self-employed", description: "You work for yourself" },
] as const;

/** Web's `INCOME_MODE_OPTIONS`. */
export const INCOME_MODE_OPTIONS = [
  { value: "gross", label: "Salary before tax", description: "A year" },
  { value: "net", label: "Take-home pay", description: "A month" },
] as const;

/** Web's `REGION_OPTIONS`. */
export const REGION_OPTIONS = [
  { value: "ENGLAND", label: "England" },
  { value: "WALES", label: "Wales" },
  { value: "SCOTLAND", label: "Scotland" },
  { value: "NORTHERN_IRELAND", label: "Northern Ireland" },
] as const;

/** Web's `STUDENT_LOAN_OPTIONS`. */
export const STUDENT_LOAN_OPTIONS = [
  { value: "NONE", label: "None" },
  { value: "PLAN_1", label: "Plan 1" },
  { value: "PLAN_2", label: "Plan 2" },
  { value: "PLAN_4", label: "Plan 4 (Scotland)" },
  { value: "PLAN_5", label: "Plan 5" },
  { value: "POSTGRAD", label: "Postgraduate loan" },
] as const;

/** Web's `HousingStep`. */
export const HOUSING = {
  description: "Your regular costs show what is left over each month and your breathing room.",
  legend: "Your housing",
  costPlaceholder: "For example, 900",
  homeValueLabel: "What your home is worth",
  homeValuePlaceholder: "For example, 300,000",
  mortgageLabel: "Mortgage left to pay",
  mortgagePlaceholder: "For example, 200,000",
  otherLabel: "Other monthly spending (bills, food, travel, subscriptions)",
  otherHint: "A ballpark figure is fine. You can split it into budget categories later.",
  otherPlaceholder: "For example, 1,100",
} as const;

/** Web's `HOUSING_OPTIONS`: four answers with equal weight, in a fixed order. */
export const HOUSING_OPTIONS: ReadonlyArray<{ value: HousingStatus; label: string }> = [
  { value: "renting", label: "Renting" },
  { value: "mortgage", label: "Paying a mortgage" },
  { value: "own_outright", label: "Own with no mortgage" },
  { value: "living_with_family", label: "Living with family or friends" },
];

/** Web's `COST_FIELD`: the monthly amount's label for each answer that has one. */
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

/** Web's `HomeEquityLine`. */
export const HOME_EQUITY = {
  label: "Your equity",
} as const;

/** Web's `SavingsDebtStep`. */
export const SAVINGS = {
  title: "Savings and debt",
  description:
    "Ballpark balances are enough to work out your net worth. Leave a box empty if you do not know the figure.",
  cashLabel: "Cash and ISA savings",
  /** Web's outside the UK, where there are no ISAs. */
  cashLabelOutsideUk: "Cash savings",
  cashPlaceholder: "For example, 5,000",
  potLabel: "Pension pot",
  potPlaceholder: "For example, 15,000",
  percentLabel: "Your pension contribution (% of pay before tax)",
  percentHint: "Enter 0 if you do not pay into one.",
  percentPlaceholder: "For example, 5",
  debtLabel: "Owed on credit cards and loans",
  debtHint: "Do not include a mortgage. Enter 0 if you owe nothing on cards or loans.",
  debtPlaceholder: "For example, 2,000",
} as const;

/** The app's Finish label: web's "Finish and open dashboard", where the app's dashboard is Home. */
const FINISH_LABEL = "Finish and open Home";

/** Web's `FinishSummary`, with "on this phone" for "in this browser tab". */
export const REVIEW = {
  title: "Review what will be saved",
  edit: "Edit",
  editGroup: (title: string) => `Edit ${title}`,
  sectionsTitle: "Sections we have set up for you",
  nothingAdded: "Nothing added yet.",
  skipped: "Skipped",
  missingLine: (missing: string) => `${missing} to finish setting up.`,
  editIncome: "Edit you and income",
  finish: FINISH_LABEL,
  finishToBudget: "Finish and add common budget items",
  saving: "Saving…",
  savedNotes: {
    partial: `Some of your details are saved. Select "${FINISH_LABEL}" again to save the rest.`,
    get unconfirmed() {
      return `We could not confirm your details were saved. They are still on ${thisDevice()}. Select "${FINISH_LABEL}" again.`;
    },
  },
  aMonth: (amount: string) => `${amount} a month`,
} as const;

/** Web's review row labels. */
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
  cash: "Cash and ISA savings",
  cashOutsideUk: "Cash savings",
  pot: "Pension pot",
  percent: "Pension contribution",
  debt: "Owed on credit cards and loans",
} as const;

/** Web's `HOUSING_COST_LABEL`: the review's housing amount label, per answer. */
export const REVIEW_HOUSING_COST: Partial<Record<HousingStatus, string>> = {
  renting: "Monthly rent",
  mortgage: "Monthly mortgage payment",
  living_with_family: "What you pay each month",
};

/** Web's `useFinishOnboarding` and `draft.ts` errors, with "on this phone". */
export const SAVE_ERRORS = {
  get finish() {
    return `We could not save your details. They are still on ${thisDevice()}. Check your connection and try again.`;
  },
  partial:
    "We saved some of your details, but not all. Check your connection, then finish again to save the rest.",
  get saveAndExit() {
    return `We could not save your details. They are still on ${thisDevice()}. Check your connection and try again.`;
  },
  /** Web's toast after Finish. */
  saved: "Details saved",
} as const;

/** The app's own: setup needs a connection, and a setup screen that could not load. */
export const ONBOARDING_APP = {
  offline: "Setting up Flump needs a connection. Try again once you are back online.",
  loadErrorHeading: "We could not open setup",
  loading: "Loading setup",
} as const;

/** Web's `SetupChecklist`, and `formatWarmConfirmation({ kind: "setupComplete" })`. */
export const CHECKLIST = {
  heading: "Finish setting up",
  next: (label: string) => `Next: ${label}`,
  /** Web's close button's name; the app shows the word in place of web's cross. */
  hide: "Hide setup checklist",
  hideShort: "Hide",
  notForMe: "Not for me",
  notForMeLabel: (label: string) => `Not for me, skip ${label}`,
  done: "Done",
  notDone: "Not done",
  ring: "Setup progress",
  ringValue: (done: number, total: number) => `${done} of ${total}`,
  finishedHeading: "Setup finished",
  finishedBody: "Everything on your dashboard now uses your own figures.",
  skipError: "We could not save that step change. Try again.",
} as const;

/** Web's `BudgetSetupWizard`: the welcome and the common entries (the steps the app has). */
export const WIZARD = {
  setupLabel: "Budget setup",
  addTitle: "Add common budget items",
  addDescription:
    "Add the common items your budget does not have yet. Your saved entries stay as they are.",
  welcomeTitle: "Set up your budget",
  welcomeDescription:
    "Set up your monthly budget to see where your money goes and your breathing room.",
  defaultsTitle: "Start with common entries",
  defaultsDescription: "Start from common entries, or from a blank budget.",
  welcomePoints: [
    "Enter your income and monthly spending",
    "Fill in the amounts for any common entries you add",
    "See what is left over each month",
    "See your breathing room",
  ],
  commonItemsLabel: "Common budget items",
  alreadyIn: ": already in your budget",
  addHint: "The amounts start empty for you to fill in. Select Next to go on without adding them.",
  allPresent: "Your budget already has all of these.",
  addOne: "Add this item",
  addMany: "Add these items",
  adding: "Adding…",
  commonTitle: "Common entries",
  /** `items` is the engine's `wizardCommonItemsInWords`, so the words match what is added. */
  commonBody: (items: string) =>
    `${items}, with the amounts left for you to fill in. You can change or remove each one in the next steps.`,
  addCommon: "Add common entries",
  blankTitle: "Start from scratch",
  blankBody: "Begin with a blank budget and enter only what applies to you.",
  startBlank: "Start blank",
  cancel: "Cancel",
  back: "Back",
  /** The way out from any step to the Budget page, as web's "Back to budget". */
  backToBudget: "Back to budget",
  next: "Next",
  stepOf: (step: number, total: number) => `Step ${step} of ${total}`,
  /** The app's own: an add that did not save. */
  addFailed: "We could not add these items. Nothing has changed. Try again.",
} as const;
