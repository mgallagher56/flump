import { ukCalendarYear } from "./birth-year.js";
import { usesUkRules } from "./countries.js";
import { STEP_IDS } from "./onboarding-steps.js";
import type { StepId } from "./onboarding-steps.js";
import { isFigureKnown } from "./picture/figure.js";
import type { ProfileFacts } from "./picture/input.js";
import { selectTakeHome } from "./picture/selectors/take-home.js";
import { SET_UP_ACCOUNTS, SET_UP_BUDGET_LINES } from "./set-up-records.js";
import type { UkTaxYear } from "./types.js";
import { studentLoanThresholdNotPublishedNotice } from "./uk-tax-year.js";

export type OnboardingTaxRegion = "ENGLAND" | "WALES" | "SCOTLAND" | "NORTHERN_IRELAND";
export type EmploymentType = "employed" | "self-employed";
export type IncomeMode = "gross" | "net";
export const HOUSING_STATUSES = [
  "renting",
  "mortgage",
  "own_outright",
  "living_with_family",
] as const;
export type HousingStatus = (typeof HOUSING_STATUSES)[number];

/**
 * Keys onboarding switches on, matching web's `EnabledKey` and mobile's: the pages (`AppPageKey`,
 * `PageKey`) and the section switches that are not pages, `landlord`, `invoicing`,
 * `splitCosts` (Group expenses) and `business`. No answer points to the last two, but a saved pick
 * keeps them on.
 */
export type OnboardingPageKey =
  | "accounts"
  | "budget"
  | "debt"
  | "savings"
  | "pension"
  | "retirement"
  | "mortgage"
  | "tax"
  | "landlord"
  | "invoicing"
  | "splitCosts"
  | "business";

/** Saved profile facts beyond the onboarding answers that switch a section on. */
export interface InferModulesFacts {
  /** The profile says the person has rental income (`hasRentalIncome`). */
  hasRentalIncome?: boolean | null;
  /** The profile's country: outside the UK the UK-only sections stay off. */
  country?: string | null;
}

/** True for the answers where the person owns the home they live in. */
export const ownsHome = (status: HousingStatus | null): boolean =>
  status === "mortgage" || status === "own_outright";

/**
 * Everything onboarding collects. `null` means "not given" (unknown), never zero: a typed 0 is a
 * real amount. Derived figures treat unknown as 0 for arithmetic only; saves use the raw values.
 */
export interface OnboardingValues {
  age: number | null;
  employmentType: EmploymentType;
  incomeMode: IncomeMode;
  grossSalary: number | null;
  monthlyTakeHome: number | null;
  studentLoanPlan: string;
  taxRegion: OnboardingTaxRegion | null;
  /** Null until the person picks an answer: never presumed to be renting. */
  housingStatus: HousingStatus | null;
  monthlyHousingCost: number | null;
  propertyValue: number | null;
  mortgageBalance: number | null;
  monthlyOtherOutgoings: number | null;
  cashSavings: number | null;
  pensionPot: number | null;
  pensionPercent: number | null;
  isSalarySacrifice: boolean | null;
  unsecuredDebt: number | null;
}

export const INITIAL_VALUES: OnboardingValues = {
  age: null,
  employmentType: "employed",
  incomeMode: "gross",
  grossSalary: null,
  monthlyTakeHome: null,
  studentLoanPlan: "NONE",
  taxRegion: null,
  housingStatus: null,
  monthlyHousingCost: null,
  propertyValue: null,
  mortgageBalance: null,
  monthlyOtherOutgoings: null,
  cashSavings: null,
  pensionPot: null,
  pensionPercent: null,
  isSalarySacrifice: null,
  unsecuredDebt: null,
};

export { STEP_IDS, type StepId } from "./onboarding-steps.js";

/** Step numbers count from 1, matching the stepper. */
export const REVIEW_STEP = STEP_IDS.length;

/** How the user last left a step: with something entered ("complete") or with nothing ("skipped"). */
export type StepOutcome = "complete" | "skipped";

/** The answers a step asks for that start empty. */
const STEP_FIELDS: Partial<Record<StepId, Array<keyof OnboardingValues>>> = {
  income: ["grossSalary", "monthlyTakeHome", "taxRegion", "age"],
  housing: [
    "housingStatus",
    "monthlyHousingCost",
    "propertyValue",
    "mortgageBalance",
    "monthlyOtherOutgoings",
  ],
  savings: ["cashSavings", "pensionPot", "pensionPercent", "isSalarySacrifice", "unsecuredDebt"],
};

/**
 * True when a step holds any answer: a field that is not null, or on the income step "How you earn"
 * or the loan plan moved from where it starts (neither is ever empty).
 */
export function stepHasEntries(id: StepId | undefined, values: OnboardingValues): boolean {
  if (!id) {
    return false;
  }
  if (
    id === "income" &&
    (values.employmentType !== INITIAL_VALUES.employmentType ||
      values.studentLoanPlan !== INITIAL_VALUES.studentLoanPlan)
  ) {
    return true;
  }
  return (STEP_FIELDS[id] ?? []).some((field) => values[field] !== null);
}

/**
 * The rollout areas an onboarding answer feeds: the area whose page shows what Finish saves from it
 * (an account row, a budget entry or a profile figure). Names match the rollout flag keys in
 * `@flump/api-contract` (`FeatureKey`); answers not listed (income, age, region) serve every area.
 */
export type OnboardingArea = "budget" | "mortgage" | "savings" | "pension" | "debt";

const FIELD_AREAS: Partial<Record<keyof OnboardingValues, ReadonlyArray<OnboardingArea>>> = {
  // How the person lives sets the housing payment (Budget) and whether a home and mortgage are
  // asked for (Mortgage), so it is asked while either is open.
  housingStatus: ["budget", "mortgage"],
  monthlyHousingCost: ["budget"],
  monthlyOtherOutgoings: ["budget"],
  propertyValue: ["mortgage"],
  mortgageBalance: ["mortgage"],
  cashSavings: ["savings"],
  pensionPot: ["pension"],
  pensionPercent: ["pension"],
  isSalarySacrifice: ["pension"],
  unsecuredDebt: ["debt"],
};

/**
 * Answers that change the take-home figure itself. They are asked only with their area, but a
 * saved answer is kept while the area is closed, so the take-home stays the person's real one.
 */
const TAKE_HOME_FIELDS: ReadonlySet<keyof OnboardingValues> = new Set([
  "pensionPercent",
  "isSalarySacrifice",
]);

/** Whether onboarding asks for an answer: always, unless no area it feeds is open yet. */
export function isOnboardingFieldShown(
  field: keyof OnboardingValues,
  isAreaOn: (area: OnboardingArea) => boolean,
): boolean {
  const areas = FIELD_AREAS[field];
  return areas === undefined || areas.some(isAreaOn);
}

/**
 * The answers asked for only when their area was picked at the start of set-up, or once an answer is
 * there (a draft, or figures brought from a calculator), each with that area.
 */
export const PICKED_FIELDS = {
  pensionPot: "pension",
  unsecuredDebt: "debt",
} as const satisfies Partial<Record<keyof OnboardingValues, OnboardingPageKey>>;
export type PickedField = keyof typeof PICKED_FIELDS;
export const PICKED_FIELD_KEYS: ReadonlyArray<PickedField> = ["pensionPot", "unsecuredDebt"];
export const isPickedField = (field: keyof OnboardingValues): field is PickedField =>
  field in PICKED_FIELDS;

/**
 * The steps onboarding shows, in order. An optional step is left out when none of its answers'
 * areas is open (rollout flags): it would only save rows that no page could show yet. An app that
 * asks some questions of only some people says which with `isShown`, so no step is left empty.
 */
export function onboardingSteps(
  isAreaOn: (area: OnboardingArea) => boolean,
  isShown = (field: keyof OnboardingValues) => isOnboardingFieldShown(field, isAreaOn),
): Array<StepId> {
  return STEP_IDS.filter((id) => STEP_FIELDS[id]?.some(isShown) ?? true);
}

/**
 * The answers with those for areas not open set back to unanswered, so a saved draft or seeded
 * figure for a closed area is neither shown on the review nor saved by Finish.
 */
export function withoutClosedAreaAnswers(
  values: OnboardingValues,
  isAreaOn: (area: OnboardingArea) => boolean,
): OnboardingValues {
  const keep = <K extends keyof OnboardingValues>(field: K): OnboardingValues[K] | null =>
    TAKE_HOME_FIELDS.has(field) || isOnboardingFieldShown(field, isAreaOn) ? values[field] : null;
  return {
    ...values,
    housingStatus: keep("housingStatus"),
    monthlyHousingCost: keep("monthlyHousingCost"),
    monthlyOtherOutgoings: keep("monthlyOtherOutgoings"),
    propertyValue: keep("propertyValue"),
    mortgageBalance: keep("mortgageBalance"),
    cashSavings: keep("cashSavings"),
    pensionPot: keep("pensionPot"),
    pensionPercent: keep("pensionPercent"),
    isSalarySacrifice: keep("isSalarySacrifice"),
    unsecuredDebt: keep("unsecuredDebt"),
  };
}

/**
 * The answers as a person outside the UK gives them: take-home pay is typed, never worked out, and
 * where they pay UK tax and their UK student loan plan are not asked. A UK salary, region or plan
 * from a saved draft is set back to unanswered, so it is neither shown on the review nor saved.
 */
export function withoutUkAnswers(values: OnboardingValues): OnboardingValues {
  return {
    ...values,
    incomeMode: "net",
    grossSalary: null,
    taxRegion: null,
    studentLoanPlan: "NONE",
  };
}

/**
 * The answers as a person in the UK gives them: a yearly salary before tax, never a typed take-home
 * (owner, 24 December 2026). One typed before then, or carried over from a move, is set aside.
 */
export function withUkAnswers(values: OnboardingValues): OnboardingValues {
  return { ...values, incomeMode: "gross", monthlyTakeHome: null };
}

/**
 * Stepper overrides from what the user actually did, so a skipped or never-visited step is never
 * shown as complete. Steps after the current one with no outcome keep the stepper default.
 * `steps` is the steps shown (all of them unless an area is not open yet).
 */
export function stepperStates(
  outcomes: Partial<Record<StepId, StepOutcome>>,
  current: number,
  steps: ReadonlyArray<StepId> = STEP_IDS,
): Partial<Record<StepId, StepOutcome>> {
  const states: Partial<Record<StepId, StepOutcome>> = {};
  for (const [index, id] of steps.entries()) {
    if (index + 1 === current) {
      continue;
    }
    const outcome = outcomes[id];
    if (outcome) {
      states[id] = outcome;
    } else if (index + 1 < current) {
      states[id] = "skipped";
    }
  }
  return states;
}

/** Updates housing status while clearing figures that no longer apply to the new answer. */
export function applyHousingStatusChange(
  current: OnboardingValues,
  housingStatus: HousingStatus,
): OnboardingValues {
  return {
    ...current,
    housingStatus,
    // A new answer starts with no amount, so rent never carries over into a mortgage payment.
    monthlyHousingCost: current.housingStatus === housingStatus ? current.monthlyHousingCost : null,
    // Only a mortgage has a balance; only a home the person owns has a value to give.
    mortgageBalance: housingStatus === "mortgage" ? current.mortgageBalance : null,
    propertyValue: ownsHome(housingStatus) ? current.propertyValue : null,
  };
}

export const AGE_MIN = 16;
export const AGE_MAX = 100;
export const AGE_ERROR = `Enter an age between ${AGE_MIN} and ${AGE_MAX}`;

/** A typed age outside 16 to 100 or with decimals is left unset rather than failing the save. */
export const birthYearFromAge = (age: number | null, now = new Date()): number | undefined =>
  age !== null && Number.isInteger(age) && age >= AGE_MIN && age <= AGE_MAX
    ? ukCalendarYear(now) - age
    : undefined;

/** True when an age was typed but cannot be saved. An empty age is not an error. */
export const isInvalidAge = (age: number | null): boolean =>
  age !== null && birthYearFromAge(age) === undefined;

const percentFormat = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 });

/**
 * The facts onboarding has so far, as the engine reads a saved profile. Unanswered pension and
 * salary sacrifice count as none (0% and net pay) for the live figure only, and the note under it
 * says so (`takeHomeNote`); a blank pension is never saved. Region stays null so the engine names
 * its assumption.
 */
export function onboardingTakeHomeFacts(values: OnboardingValues): ProfileFacts {
  const salary = values.grossSalary ?? 0;
  return {
    annualSalary: salary > 0 ? salary : null,
    employmentType: values.employmentType,
    taxRegion: values.taxRegion,
    studentLoanPlans: values.studentLoanPlan === "NONE" ? [] : [values.studentLoanPlan],
    pensionPercent: values.pensionPercent ?? 0,
    isSalarySacrifice: values.isSalarySacrifice ?? false,
  };
}

/** Under the live take-home while the pension field is blank: it is worked out with none. */
const BEFORE_PENSION_NOTE = "Before any pension contribution";

/**
 * One sentence naming the deductions the take-home includes, or null when there are none. While
 * the pension is blank the figure has no pension in it, so the note says so plainly: the Dashboard
 * shows take-home as not set until a rate is saved.
 */
function takeHomeIncludesNote(values: OnboardingValues): string | null {
  const pension = (values.pensionPercent ?? 0) > 0;
  const loan = values.studentLoanPlan !== "NONE";
  if (values.pensionPercent === null) {
    return loan ? `Now includes your student loan. ${BEFORE_PENSION_NOTE}` : BEFORE_PENSION_NOTE;
  }
  if (!pension && !loan) {
    return null;
  }
  const pensionPart = `your ${percentFormat.format(values.pensionPercent ?? 0)}% pension`;
  if (pension && loan) {
    return `Now includes ${pensionPart} and student loan`;
  }
  return pension ? `Now includes ${pensionPart}` : "Now includes your student loan";
}

interface MonthlyDeductions {
  /** Income tax and National Insurance together. */
  tax: number;
  studentLoan: number;
  pension: number;
}

export interface OnboardingSummary {
  hasIncome: boolean;
  canFinish: boolean;
  /** Plain words for what stops Finish, or null when nothing does. */
  missingForFinish: string | null;
  missingIncome: boolean;
  missingRegion: boolean;
  monthlyTakeHome: number;
  annualTakeHome: number;
  /**
   * Why the take-home moved as answers came in ("Now includes your 5% pension and student
   * loan"), or null when no pension or student loan is in it, or in net mode.
   */
  takeHomeNote: string | null;
  /**
   * The one line shown in place of the take-home when the year's rates for this person are not
   * published (Scottish 2027/28), or null. The figure is then not available, never £0.
   */
  takeHomeRefusal: string | null;
  /** What comes off the salary each month, or null where the take-home is typed or not worked out. */
  monthlyDeductions: MonthlyDeductions | null;
  /** True in take-home mode: the figure is the one typed, not an estimate. */
  takeHomeTyped: boolean;
  monthlyHousing: number;
  otherOutgoings: number;
  /** Null when the take-home is refused (the year's rates are not published), never a guess. */
  monthlySurplus: number | null;
  homeEquity: number;
  startingNetWorth: number;
  /** False until at least one balance or property figure has been given. */
  hasNetWorthInputs: boolean;
}

/**
 * Live figures for the summary bar and the review. `ukRules: false` is a person outside the UK,
 * whose answers come through `withoutUkAnswers`. Empty fields count as 0 here, never when saved.
 */
export function deriveOnboardingSummary(
  values: OnboardingValues,
  opts: {
    taxYear?: UkTaxYear;
    ukRules?: boolean;
    studentLoanPlans?: ReadonlyArray<string> | null;
  } = {},
): OnboardingSummary {
  const salary = values.grossSalary ?? 0;
  const takeHomeNet = values.monthlyTakeHome ?? 0;
  const hasIncome = values.incomeMode === "gross" ? salary > 0 : takeHomeNet > 0;
  // Outside the UK the region is never asked, so it is never missing.
  const missingRegion = opts.ukRules !== false && values.taxRegion === null;
  const canFinish = hasIncome && !missingRegion;
  const missingForFinish = canFinish
    ? null
    : !hasIncome
      ? missingRegion
        ? "Enter your income and choose where you pay tax"
        : "Enter your income"
      : "Choose where you pay tax";

  let monthlyTakeHome = 0;
  let annualTakeHome = 0;
  let monthlyDeductions: MonthlyDeductions | null = null;
  let takeHomeNote: string | null = null;
  let takeHomeRefusal: string | null = null;
  if (values.incomeMode === "net") {
    monthlyTakeHome = takeHomeNet;
    annualTakeHome = takeHomeNet * 12;
  } else {
    // Gross mode uses the engine's one take-home selector, the same one the dashboard, budget and
    // take-home pages read, so the figure here is the figure the user sees after finishing.
    const facts = onboardingTakeHomeFacts(values);
    const takeHome = selectTakeHome(
      opts.studentLoanPlans ? { ...facts, studentLoanPlans: [...opts.studentLoanPlans] } : facts,
      opts,
    );
    if (isFigureKnown(takeHome)) {
      monthlyTakeHome = takeHome.value.monthly;
      annualTakeHome = takeHome.value.annual;
      if (takeHome.value.basis === "worked-out") {
        const { incomeTax, nationalInsurance, studentLoan, pension } = takeHome.value.monthlyParts;
        monthlyDeductions = { tax: incomeTax + nationalInsurance, studentLoan, pension };
      }
      const year = takeHome.value.taxYear;
      const loanNotice = year ? studentLoanThresholdNotPublishedNotice(year) : null;
      if (loanNotice && takeHome.assumptions?.includes(loanNotice)) {
        // A plan with no published threshold for the year is left out of the figure, so the note
        // says so instead of "Now includes your student loan".
        const includes = takeHomeIncludesNote({ ...values, studentLoanPlan: "NONE" });
        takeHomeNote = includes ? `${includes}. ${loanNotice}` : loanNotice;
      } else {
        takeHomeNote = takeHomeIncludesNote(values);
      }
    } else if (takeHome.reason === "rates-not-published") {
      takeHomeRefusal = takeHome.notice ?? null;
    }
  }

  // Own with no mortgage, or not answered, has no housing payment. Living with family or
  // friends counts what the person pays, which is optional, so empty is £0.
  const paysForHousing =
    values.housingStatus === "renting" ||
    values.housingStatus === "mortgage" ||
    values.housingStatus === "living_with_family";
  const monthlyHousing = paysForHousing ? (values.monthlyHousingCost ?? 0) : 0;
  const otherOutgoings = values.monthlyOtherOutgoings ?? 0;
  const homeEquity = ownsHome(values.housingStatus)
    ? Math.max(0, (values.propertyValue ?? 0) - (values.mortgageBalance ?? 0))
    : 0;
  const startingNetWorth =
    (values.cashSavings ?? 0) + (values.pensionPot ?? 0) + homeEquity - (values.unsecuredDebt ?? 0);

  return {
    hasIncome,
    canFinish,
    missingForFinish,
    missingIncome: !hasIncome,
    missingRegion,
    monthlyTakeHome,
    annualTakeHome,
    takeHomeNote,
    takeHomeRefusal,
    monthlyDeductions,
    takeHomeTyped: values.incomeMode === "net",
    monthlyHousing,
    otherOutgoings,
    monthlySurplus: takeHomeRefusal ? null : monthlyTakeHome - monthlyHousing - otherOutgoings,
    homeEquity,
    startingNetWorth,
    hasNetWorthInputs: [
      values.cashSavings,
      values.pensionPot,
      values.propertyValue,
      values.unsecuredDebt,
    ].some((v) => v !== null),
  };
}

/**
 * Which sections start switched on. A layout default only: it never picks action text (advice
 * boundary R4). Self Assessment is opt-in, so only self-employed people get it by default.
 */
export function inferModules(
  values: OnboardingValues,
  facts: InferModulesFacts = {},
): Array<OnboardingPageKey> {
  const modules = new Set<OnboardingPageKey>(["accounts", "budget", "savings"]);
  if ((values.unsecuredDebt ?? 0) > 0) {
    modules.add("debt");
  }
  if ((values.pensionPot ?? 0) > 0 || (values.pensionPercent ?? 0) > 0) {
    modules.add("pension");
  }
  if (
    values.housingStatus === "mortgage" ||
    (values.mortgageBalance ?? 0) > 0 ||
    (values.propertyValue ?? 0) > 0
  ) {
    modules.add("mortgage");
  }
  if (values.employmentType === "self-employed") {
    // Self Assessment, and Work log and invoicing: the invoicing switch alone shows the second
    // (owner, 16 Dec 2026).
    if (usesUkRules(facts.country)) {
      modules.add("tax");
    }
    modules.add("invoicing");
  }
  if (facts.hasRentalIncome === true && usesUkRules(facts.country)) {
    modules.add("landlord");
  }
  return Array.from(modules);
}

/** Why the review shows an area as on. */
export type SetupReason =
  | "picked"
  | "owes"
  | "pension"
  | "mortgage"
  | "home"
  | "selfEmployed"
  | "rents";

/** The person picked it, or else the answer that switched it on (`inferModules`). */
export function setupReason(
  key: OnboardingPageKey,
  values: OnboardingValues,
  picked: ReadonlyArray<OnboardingPageKey>,
): SetupReason {
  if (picked.includes(key)) {
    return "picked";
  }
  switch (key) {
    case "debt":
      return "owes";
    case "pension":
      return "pension";
    case "mortgage":
      return values.housingStatus === "mortgage" ? "mortgage" : "home";
    case "landlord":
      return "rents";
    case "tax":
    case "invoicing":
      return "selfEmployed";
    default:
      return "picked";
  }
}

export type OnboardingStudentLoanPlan = "PLAN_1" | "PLAN_2" | "PLAN_4" | "PLAN_5" | "POSTGRAD";

/** Profile patch fields onboarding reads and writes, matching `UpdateProfileRequest`. */
export interface OnboardingProfilePatch {
  employmentType?: "employed" | "self-employed" | "other" | null;
  birthYear?: number | null;
  taxRegion?: OnboardingTaxRegion | null;
  studentLoanPlans?: Array<OnboardingStudentLoanPlan> | null;
  annualSalary?: number | null;
  monthlyTakeHome?: number | null;
  housingStatus?: HousingStatus | null;
  monthlyHousingCost?: number | null;
  monthlyOtherOutgoings?: number | null;
  hasMortgage?: boolean;
  pensionPercent?: number | null;
  isSalarySacrifice?: boolean | null;
}

/** Saved profile fields `valuesFromProfile` inspects when resuming an unfinished setup. */
export interface OnboardingProfileSnapshot {
  country?: string | null;
  onboardingCompleted?: boolean | null;
  birthYear?: number | null;
  employmentType?: string | null;
  taxRegion?: OnboardingTaxRegion | null;
  studentLoanPlans?: ReadonlyArray<string> | null;
  pensionPercent?: number | null;
  isSalarySacrifice?: boolean | null;
  annualSalary?: number | null;
  monthlyTakeHome?: number | null;
  housingStatus?: string | null;
  monthlyHousingCost?: number | null;
  monthlyOtherOutgoings?: number | null;
}

function asStudentLoanPlan(value: string): Array<OnboardingStudentLoanPlan> {
  switch (value) {
    case "PLAN_1":
    case "PLAN_2":
    case "PLAN_4":
    case "PLAN_5":
    case "POSTGRAD":
      return [value];
    default:
      return [];
  }
}

/**
 * The profile facts "Save and exit" keeps: only answers the person gave, and never
 * `onboardingCompleted`, so setup carries on next time. Balances are saved as accounts only by
 * Finish (the profile has no field for them), so they are not part of the draft.
 *
 * `employmentType` always has a value in the form (it defaults to employed), so it is sent only
 * when the person answered it (`employmentAnswered`): an untouched step must not overwrite a saved
 * answer such as "other".
 */
export function draftFromValues(
  values: OnboardingValues,
  {
    employmentAnswered = false,
    now = new Date(),
  }: { employmentAnswered?: boolean; now?: Date } = {},
): OnboardingProfilePatch {
  const draft: OnboardingProfilePatch = {};
  if (employmentAnswered) {
    draft.employmentType = values.employmentType;
  }
  const birthYear = birthYearFromAge(values.age, now);
  if (birthYear !== undefined) {
    draft.birthYear = birthYear;
  }
  if (values.taxRegion) {
    draft.taxRegion = values.taxRegion;
  }
  const loanPlans = asStudentLoanPlan(values.studentLoanPlan);
  if (loanPlans.length > 0) {
    draft.studentLoanPlans = loanPlans;
  }
  if (values.incomeMode === "gross" && (values.grossSalary ?? 0) > 0) {
    draft.annualSalary = values.grossSalary;
  }
  if (values.incomeMode === "net" && (values.monthlyTakeHome ?? 0) > 0) {
    draft.monthlyTakeHome = values.monthlyTakeHome;
  }
  if (values.housingStatus) {
    draft.housingStatus = values.housingStatus;
  }
  if (values.housingStatus !== "own_outright" && values.monthlyHousingCost !== null) {
    draft.monthlyHousingCost = values.monthlyHousingCost;
  }
  if (values.monthlyOtherOutgoings !== null) {
    draft.monthlyOtherOutgoings = values.monthlyOtherOutgoings;
  }
  return draft;
}

/**
 * Where setup picks up after "Save and exit": the answers a saved profile holds. Anything not
 * saved stays unknown; housing is never presumed. Only for a person who has not finished setup.
 */
export function valuesFromProfile(
  profile: OnboardingProfileSnapshot | null | undefined,
  now = new Date(),
): OnboardingValues {
  const values: OnboardingValues = { ...INITIAL_VALUES };
  if (!profile || profile.onboardingCompleted) {
    return values;
  }
  if (typeof profile.birthYear === "number") {
    values.age = ukCalendarYear(now) - profile.birthYear;
  }
  if (profile.employmentType === "self-employed") {
    values.employmentType = "self-employed";
  }
  if (profile.taxRegion) {
    values.taxRegion = profile.taxRegion;
  }
  const plan = profile.studentLoanPlans?.[0];
  if (plan) {
    values.studentLoanPlan = plan;
  }
  if (usesUkRules(profile.country) && (profile.annualSalary ?? 0) > 0) {
    values.grossSalary = profile.annualSalary ?? null;
  } else if (!usesUkRules(profile.country) && (profile.monthlyTakeHome ?? 0) > 0) {
    values.incomeMode = "net";
    values.monthlyTakeHome = profile.monthlyTakeHome ?? null;
  }
  const status = HOUSING_STATUSES.find((s) => s === profile.housingStatus);
  if (status) {
    values.housingStatus = status;
  }
  if (typeof profile.monthlyHousingCost === "number") {
    values.monthlyHousingCost = profile.monthlyHousingCost;
  }
  if (typeof profile.monthlyOtherOutgoings === "number") {
    values.monthlyOtherOutgoings = profile.monthlyOtherOutgoings;
  }
  return values;
}

/**
 * The profile facts Finish saves, so the Dashboard's take-home (`selectTakeHome` over the saved
 * profile) equals the figure onboarding showed whenever the pension is answered or the take-home
 * was typed:
 * - take-home mode saves the typed figure as `monthlyTakeHome` and no salary (owner decision 2
 *   option A); it is net pay, never turned into a salary;
 * - salary mode saves the salary and no typed take-home (the engine works it out);
 * - a blank pension field is never saved (not as 0, not presumed), so it stays "Not set".
 */
export function onboardingProfileUpdate(
  values: OnboardingValues,
  summary: Pick<OnboardingSummary, "monthlyHousing" | "otherOutgoings">,
  {
    firstRun,
    ukRules = true,
    now = new Date(),
  }: { firstRun: boolean; ukRules?: boolean; now?: Date },
): OnboardingProfilePatch {
  const mortgageBalance = values.mortgageBalance ?? 0;
  const gross = values.incomeMode === "gross";
  const typed = values.monthlyTakeHome ?? 0;
  return {
    birthYear: birthYearFromAge(values.age, now),
    // Outside the UK a salary is not asked, so one saved before a move is kept, not cleared.
    ...(ukRules && { annualSalary: gross ? (values.grossSalary ?? null) : null }),
    monthlyTakeHome: gross ? null : typed > 0 ? typed : null,
    employmentType: values.employmentType,
    taxRegion: values.taxRegion ?? undefined,
    // Outside the UK the plan is not asked, so a saved answer is never overwritten with "none".
    ...(ukRules && { studentLoanPlans: asStudentLoanPlan(values.studentLoanPlan) }),
    // Not answered sends nothing, so a saved answer is never cleared or presumed.
    ...(values.housingStatus !== null && {
      housingStatus: values.housingStatus,
      monthlyHousingCost: summary.monthlyHousing,
    }),
    // Unanswered (skipped, or its area not open yet) sends nothing, so a saved figure stays.
    ...(values.monthlyOtherOutgoings !== null && {
      monthlyOtherOutgoings: summary.otherOutgoings,
    }),
    ...((values.housingStatus !== null || mortgageBalance > 0) && {
      hasMortgage: values.housingStatus === "mortgage" || mortgageBalance > 0,
    }),
    // Blank is left out: never saved as 0 and never presumed (owner decision 3).
    ...(values.pensionPercent !== null && { pensionPercent: values.pensionPercent }),
    // Not asked in onboarding: on the first run save net pay, the method the summary's take-home
    // (and the budget income row) used. On a later run leave the field out, so a choice saved
    // since (in settings or on the pension page) is never overwritten.
    ...(values.isSalarySacrifice !== null
      ? { isSalarySacrifice: values.isSalarySacrifice }
      : firstRun && ukRules
        ? { isSalarySacrifice: false }
        : {}),
  };
}

export interface OnboardingSeedInput {
  cash: number;
  pensionPot: number;
  mortgageBalance: number;
  /**
   * The user's own estimate of their home's value. Saved as a Property account named
   * "Home (your estimate)" so net worth and loan to value count it (E16 D3); the backend does
   * not store the profile `homeValue`. Optional: absent or 0 seeds nothing.
   */
  propertyValue?: number;
  unsecuredDebt: number;
  monthlyTakeHome: number;
  /** Null when not answered: no housing entry is named as rent then. */
  housingStatus: HousingStatus | null;
  monthlyHousing: number;
  otherOutgoings: number;
}

interface SeedJobBase {
  /** Stable key so a retry never creates the same record twice. */
  key: string;
  enabled: boolean;
}

export interface OnboardingAccountPayload {
  name: string;
  type: string;
  accountSubtype?: string;
  balance: number;
  isCurrent: boolean;
}

export interface OnboardingBudgetEntryPayload {
  name: string;
  category: string;
  amount: number;
  isIncome: boolean;
  isEssential?: boolean;
  frequency: "monthly";
  linkKind?: "housing";
}

export interface OnboardingMortgagePayload {
  name: string;
  accountSubtype: "residential_mortgage";
  balance: number;
  isCurrent: boolean;
}

/** One account or budget entry. */
export type OnboardingRecordJob =
  | (SeedJobBase & {
      endpoint: "/accounts";
      payload: OnboardingAccountPayload;
    })
  | (SeedJobBase & {
      endpoint: "/budget-entries";
      payload: OnboardingBudgetEntryPayload;
    });

/**
 * The mortgage and the home it is on, created and linked in one backend transaction (system audit
 * slice 4). Its key is the mortgage's, as a lone mortgage job's would be, so a retry that finds
 * the mortgage saved never adds a second one.
 */
export interface OnboardingMortgageWithHomeJob extends SeedJobBase {
  endpoint: "/accounts/mortgage-with-property";
  payload: {
    mortgage: OnboardingMortgagePayload;
    property: { name: string; balance: number };
  };
}

export type OnboardingSeedJob = OnboardingRecordJob | OnboardingMortgageWithHomeJob;

const accountJob = (
  { name, type }: (typeof SET_UP_ACCOUNTS)[keyof typeof SET_UP_ACCOUNTS],
  balance: number,
  accountSubtype?: string,
): OnboardingRecordJob => ({
  key: `account:${name}`,
  endpoint: "/accounts",
  payload: { name, type, ...(accountSubtype && { accountSubtype }), balance, isCurrent: true },
  enabled: balance > 0,
});

const budgetEntryJob = (
  { name, category }: (typeof SET_UP_BUDGET_LINES)[keyof typeof SET_UP_BUDGET_LINES],
  amount: number,
  isIncome: boolean,
): OnboardingRecordJob => ({
  key: `entry:${name}`,
  endpoint: "/budget-entries",
  payload: { name, category, amount, isIncome, frequency: "monthly" },
  enabled: amount > 0,
});

/** The budget entry name for each answer that has a monthly housing payment. */
const HOUSING_ENTRY: Partial<Record<HousingStatus, string>> = {
  renting: SET_UP_BUDGET_LINES.rent.name,
  mortgage: SET_UP_BUDGET_LINES.mortgagePayment.name,
  living_with_family: SET_UP_BUDGET_LINES.household.name,
};

/**
 * The initial accounts and budget entries onboarding creates on Finish. Payloads match the
 * backend's Account and BudgetEntry contract schemas.
 */
export function buildOnboardingSeedJobs(input: OnboardingSeedInput): Array<OnboardingSeedJob> {
  const housingEntry = input.housingStatus ? HOUSING_ENTRY[input.housingStatus] : undefined;
  const homeValue = input.propertyValue ?? 0;
  // Only a home the person owns is saved; any other answer's leftover value is not.
  const savesHome =
    homeValue > 0 && (input.housingStatus === "mortgage" || input.housingStatus === "own_outright");
  const hasMortgage = input.mortgageBalance > 0;
  return [
    accountJob(SET_UP_ACCOUNTS.cash, input.cash),
    accountJob(SET_UP_ACCOUNTS.pension, input.pensionPot),
    // A mortgage and a home: one call creates both and links them (slice 4), in place of two.
    ...(savesHome && hasMortgage
      ? [
          {
            key: `account:${SET_UP_ACCOUNTS.mortgage.name}`,
            endpoint: "/accounts/mortgage-with-property",
            payload: {
              mortgage: {
                name: SET_UP_ACCOUNTS.mortgage.name,
                accountSubtype: "residential_mortgage",
                balance: input.mortgageBalance,
                isCurrent: true,
              },
              property: { name: SET_UP_ACCOUNTS.home.name, balance: homeValue },
            },
            enabled: true,
          } satisfies OnboardingMortgageWithHomeJob,
        ]
      : [
          // Saved as the home, so it counts as the home and not as a second property.
          ...(savesHome ? [accountJob(SET_UP_ACCOUNTS.home, homeValue, "home")] : []),
          ...(hasMortgage ? [accountJob(SET_UP_ACCOUNTS.mortgage, input.mortgageBalance)] : []),
        ]),
    ...(input.unsecuredDebt > 0 ? [accountJob(SET_UP_ACCOUNTS.debts, input.unsecuredDebt)] : []),
    budgetEntryJob(SET_UP_BUDGET_LINES.takeHome, input.monthlyTakeHome, true),
    // Linked to the saved housing payment (the profile figure saved with these answers, or the
    // mortgage account's payment once one is saved): no copy that goes stale (audit slice 5).
    ...(input.monthlyHousing > 0 && housingEntry
      ? [
          {
            key: `entry:${housingEntry}`,
            endpoint: "/budget-entries",
            payload: {
              name: housingEntry,
              category: "housing",
              amount: 0,
              isIncome: false,
              isEssential: true,
              frequency: "monthly",
              linkKind: "housing",
            },
            enabled: true,
          } satisfies OnboardingRecordJob,
        ]
      : []),
    ...(input.otherOutgoings > 0
      ? [budgetEntryJob(SET_UP_BUDGET_LINES.living, input.otherOutgoings, false)]
      : []),
  ];
}
