import { isFigureKnown } from "./picture/figure.js";
import type { Figure } from "./picture/figure.js";
import { profileFactsFromProfile } from "./picture/input.js";
import type { MissingKey, ProfileFacts, StoredProfile } from "./picture/input.js";
import { selectTakeHome } from "./picture/selectors/take-home.js";
import type { TakeHome } from "./picture/selectors/take-home.js";
import type { UkTaxYear } from "./types.js";
import { studentLoanThresholdNotPublishedNotice } from "./uk-tax-year.js";

/**
 * The Take-home pay page's figures and rules (E12 S13): the decisions web's Take-home page made
 * outside the engine, moved here so web and the mobile app's Pay tab call one function each. The
 * figures and workings are `selectTakeHome`'s, passed through unchanged. Facts and figures only:
 * the words stay with each app's copy, apart from the names of the missing facts, which both apps
 * put into one prompt the same way.
 */

/** The pay rise the what-if starts at, before tax, a year. */
export const DEFAULT_RAISE = 5000;
/** The pay rise slider's range: £0 to £20,000 a year, in £500 steps. */
export const PAY_RISE_MAX = 20_000;
export const PAY_RISE_STEP = 500;

/** Plain names for the facts take-home needs, for the one setup prompt. */
export const MISSING_LABELS: Partial<Record<MissingKey, string>> = {
  employmentType: "employment type",
  pensionPercent: "pension contribution",
  isSalarySacrifice: "pension method",
};

/** "a", "a and b", "a, b and c". */
export const listWords = (words: ReadonlyArray<string>): string =>
  words.length <= 1
    ? (words[0] ?? "")
    : `${words.slice(0, -1).join(", ")} and ${words.at(-1) ?? ""}`;

type WorkedOutTakeHome = Extract<TakeHome, { basis: "worked-out" }>;

/** Which deductions the strip's third card holds. */
export type PayThirdCard = "pensionAndStudentLoan" | "pension" | "studentLoan";

/**
 * The strip after monthly pay before tax. With a pension or student loan: tax and NI, then the
 * pension and loan. With neither: Income Tax, then National Insurance, each null when nothing
 * comes off (shown as "None", never £0).
 */
export type PayStrip =
  | {
      kind: "taxAndNiThenDeductions";
      taxAndNationalInsurance: number | null;
      deductions: number;
      thirdCard: PayThirdCard;
    }
  | {
      kind: "incomeTaxThenNationalInsurance";
      incomeTax: number | null;
      nationalInsurance: number | null;
    };

export type PayPageState =
  /** No salary and no typed take-home: the page asks for the salary. */
  | { kind: "noSalary" }
  /** A salary, but facts it needs are missing: `missingWords` names them for the one prompt. */
  | { kind: "missingFacts"; missingWords: string }
  /** No estimate for the year: the engine's line, or null when it gave none. */
  | { kind: "refused"; notice: string | null }
  /** A take-home typed as net pay, shown as entered, in whole pounds a month. */
  | { kind: "typed"; monthly: number }
  | {
      kind: "workedOut";
      takeHome: WorkedOutTakeHome;
      strip: PayStrip;
      /** The hero's line when a student loan plan is left out for the year, else null. */
      loanLeftOutNotice: string | null;
      /** The figure's other assumptions, for the details. */
      otherAssumptions: Array<string>;
      /** Tax, NI, pension and student loan as a share of the salary (0.21 for 21%). */
      shareNotTakenHome: number;
      /** The salary less the pension contribution, never below £0. */
      payAfterPension: number;
    };

export interface PayPage {
  /** The saved salary before tax, a year, or 0 when none is saved. */
  savedSalary: number;
  facts: ProfileFacts;
  taxYear: UkTaxYear;
  /** The saved take-home figure, as `selectTakeHome` gives it. */
  takeHome: Figure<TakeHome>;
  state: PayPageState;
}

export interface PayPageInput {
  profile: StoredProfile | null | undefined;
  /** The saved salary before tax, a year; 0, null or undefined when none is saved. */
  annualSalary: number | null | undefined;
  taxYear: UkTaxYear;
}

function payStrip(v: WorkedOutTakeHome): PayStrip {
  const parts = v.monthlyParts;
  if (parts.pension > 0 || parts.studentLoan > 0) {
    return {
      kind: "taxAndNiThenDeductions",
      taxAndNationalInsurance: v.workings.secondCard.total ?? null,
      deductions: v.workings.thirdCard.total ?? 0,
      thirdCard:
        parts.pension > 0 && parts.studentLoan > 0
          ? "pensionAndStudentLoan"
          : parts.pension > 0
            ? "pension"
            : "studentLoan",
    };
  }
  return {
    kind: "incomeTaxThenNationalInsurance",
    incomeTax: parts.incomeTax > 0 ? parts.incomeTax : null,
    nationalInsurance: parts.nationalInsurance > 0 ? parts.nationalInsurance : null,
  };
}

function payPageState(
  takeHome: Figure<TakeHome>,
  savedSalary: number,
  taxYear: UkTaxYear,
): PayPageState {
  if (!isFigureKnown(takeHome)) {
    if (takeHome.missing.includes("annualSalary")) {
      return { kind: "noSalary" };
    }
    const missingWords = listWords(takeHome.missing.flatMap((key) => MISSING_LABELS[key] ?? []));
    return missingWords
      ? { kind: "missingFacts", missingWords }
      : { kind: "refused", notice: takeHome.notice ?? null };
  }
  const v = takeHome.value;
  if (v.basis === "typed") {
    return { kind: "typed", monthly: v.monthly };
  }
  // A student loan plan with no published threshold for the year is left out of the figure, so
  // the hero says so rather than leaving it to the details.
  const notice = studentLoanThresholdNotPublishedNotice(taxYear);
  const assumptions = takeHome.assumptions ?? [];
  return {
    kind: "workedOut",
    takeHome: v,
    strip: payStrip(v),
    loanLeftOutNotice: assumptions.includes(notice) ? notice : null,
    otherAssumptions: assumptions.filter((a) => a !== notice),
    shareNotTakenHome: savedSalary > 0 ? (savedSalary - v.annual) / savedSalary : 0,
    payAfterPension: Math.max(0, savedSalary - v.pension),
  };
}

/** The Take-home pay page from the saved profile and salary, for the given tax year. */
export function selectPayPage(input: PayPageInput): PayPage {
  const salary = input.annualSalary;
  const savedSalary = salary && salary > 0 ? salary : 0;
  const facts: ProfileFacts = {
    ...profileFactsFromProfile(input.profile),
    annualSalary: savedSalary > 0 ? savedSalary : null,
  };
  const takeHome = selectTakeHome(facts, { taxYear: input.taxYear });
  return {
    savedSalary,
    facts,
    taxYear: input.taxYear,
    takeHome,
    state: payPageState(takeHome, savedSalary, input.taxYear),
  };
}

/**
 * "A pay rise": the change in monthly take-home a rise before tax would make, in whole pounds.
 * 0 when there is no worked-out estimate to start from (a typed take-home included), the rise is
 * not above £0, or the raised pay has no estimate. Changes no saved figure.
 */
export function selectPayRise(page: PayPage, salaryIncrease: number): number {
  if (page.state.kind !== "workedOut" || !isFigureKnown(page.takeHome) || salaryIncrease <= 0) {
    return 0;
  }
  const raised = selectTakeHome(page.facts, {
    taxYear: page.taxYear,
    overrides: { annualSalary: page.savedSalary + salaryIncrease },
  });
  return isFigureKnown(raised) ? raised.value.monthly - page.takeHome.value.monthly : 0;
}
