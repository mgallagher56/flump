import { isFigureKnown } from "./picture/figure.js";
import type { Figure } from "./picture/figure.js";
import { profileFactsFromProfile } from "./picture/input.js";
import type { MissingKey, ProfileFacts, StoredProfile } from "./picture/input.js";
import { selectTakeHome } from "./picture/selectors/take-home.js";
import type { MonthlyPayParts, TakeHome } from "./picture/selectors/take-home.js";
import type { UkTaxYear } from "./types.js";
import { studentLoanThresholdNotPublishedNotice } from "./uk-tax-year.js";

/**
 * The Take-home pay page's figures and rules (E12 S13): the decisions web's Take-home page made
 * outside the engine, moved here so web and the mobile app's Pay tab call one function each. The
 * figures and workings are `selectTakeHome`'s, passed through unchanged. Facts and figures only:
 * the words stay with each app's copy, apart from the names of the missing facts, which both apps
 * put into one prompt the same way.
 */

/** The pay change the what-if starts at, before tax, a year: a £5,000 rise. */
export const DEFAULT_PAY_CHANGE = 5000;
/**
 * The pay change's range: up to £50,000 a year either way, in £500 steps (owner, 10 December 2026:
 * a rise up to £50,000, and a fall too). A fall always leaves some pay (`payChangeMin`).
 */
export const PAY_CHANGE_MAX = 50_000;
export const PAY_CHANGE_STEP = 500;

/**
 * The lowest change for a saved salary: £50,000 less, or, when the salary is smaller, the largest
 * whole £500 step that still leaves some pay (pay of £0 has no take-home estimate). Whole steps, so
 * a slider counting its £500 steps from here still reaches £0, the £5,000 start and £50,000.
 */
export const payChangeMin = (savedSalary: number): number =>
  -Math.min(
    PAY_CHANGE_MAX,
    Math.max(0, Math.ceil(savedSalary / PAY_CHANGE_STEP) * PAY_CHANGE_STEP - PAY_CHANGE_STEP),
  );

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
  /** Outside the UK with no take-home typed: the page asks for it, never for a salary. */
  | { kind: "noTakeHome" }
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
  /**
   * False outside the UK: take-home is only the figure typed, so the page shows no salary, tax or
   * deductions and offers no what-if.
   */
  worksOutPay: boolean;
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
    if (takeHome.missing.includes("monthlyTakeHome")) {
      return { kind: "noTakeHome" };
    }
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
    worksOutPay: facts.ukRules !== false,
    takeHome,
    state: payPageState(takeHome, savedSalary, input.taxYear),
  };
}

/**
 * What a change in pay before tax would do, a month, in whole pounds: the change in take-home pay
 * (`monthly`) and in each part of the pay (`parts`, the difference between the two
 * `monthlyParts`), so the parts add up to the change in monthly pay before tax. A rise gives
 * positive figures and a fall negative ones.
 */
export interface PayChange {
  /** The change worked out, held inside `payChangeMin` and `PAY_CHANGE_MAX`, a year. */
  held: number;
  monthly: number;
  /** The change in monthly pay before tax: the parts' changes added up. */
  payBeforeTax: number;
  parts: MonthlyPayParts;
}

/**
 * "Change your pay": the take-home and deductions a change in pay before tax would make, from
 * the page's saved figures. The change is held inside `payChangeMin` and `PAY_CHANGE_MAX`. Null
 * when there is no worked-out estimate to start from (a typed take-home included), the change is
 * £0, or the changed pay has no estimate. Changes no saved figure.
 */
export function selectPayChange(page: PayPage, change: number): PayChange | null {
  if (page.state.kind !== "workedOut" || !isFigureKnown(page.takeHome)) {
    return null;
  }
  const held = Math.min(PAY_CHANGE_MAX, Math.max(payChangeMin(page.savedSalary), change));
  if (held === 0 || !Number.isFinite(held)) {
    return null;
  }
  const changed = selectTakeHome(page.facts, {
    taxYear: page.taxYear,
    overrides: { annualSalary: page.savedSalary + held },
  });
  if (!isFigureKnown(changed) || changed.value.basis !== "worked-out") {
    return null;
  }
  const before = page.takeHome.value;
  if (before.basis !== "worked-out") {
    return null;
  }
  const after = changed.value;
  const was = before.monthlyParts;
  const now = after.monthlyParts;
  const parts: MonthlyPayParts = {
    incomeTax: now.incomeTax - was.incomeTax,
    nationalInsurance: now.nationalInsurance - was.nationalInsurance,
    pension: now.pension - was.pension,
    studentLoan: now.studentLoan - was.studentLoan,
    takeHome: now.takeHome - was.takeHome,
  };
  const payBeforeTax =
    parts.incomeTax + parts.nationalInsurance + parts.pension + parts.studentLoan + parts.takeHome;
  return { held, monthly: after.monthly - before.monthly, payBeforeTax, parts };
}
