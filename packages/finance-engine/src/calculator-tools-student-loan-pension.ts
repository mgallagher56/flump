/**
 * The public "Student loan or pension" calculator's rules: the same drop in take-home pay for one
 * tax year, as an extra payment to the loan and as a pension contribution by salary sacrifice.
 * Two sets of figures and no verdict: nothing here ranks them or takes one from the other (advice
 * policy R1, R7). One year only, so no pay, interest or growth is guessed. The words, and the
 * switch that keeps the tool closed, are `@flump/copy/studentLoanPension`.
 */

import type { StudentLoanToolPlan, ToolRatesBanner } from "./calculator-tools-tax.js";
import { floorAtZero } from "./calculator-tools.js";
import type { ToolLimit } from "./calculator-tools.js";
import { evaluateUkStudentLoanOrRefusal } from "./debt-payoff.js";
import { pensionForTakeHome } from "./pension-for-take-home.js";
import type { UkTaxRegion, UkTaxYear } from "./types.js";
import { UK_SCHEDULED_RULES } from "./uk-scheduled-rules.js";
import { scenarioWithPublishedRates } from "./uk-take-home-core.js";
import type { UkIncomeScenario } from "./uk-take-home-core.js";
import { computeUkTakeHome } from "./uk-take-home.js";
import { getUkCalendarDate, getUkTaxYearContext } from "./uk-tax-year-calendar.js";
import { roundPence } from "./uk-tax-year.js";

export const STUDENT_LOAN_PENSION_LIMITS = {
  salary: { min: 0, max: 200_000, step: 500 },
  balance: { min: 0, max: 150_000, step: 500 },
  monthly: { min: 10, max: 500, step: 10 },
} as const satisfies Record<string, ToolLimit>;

export interface StudentLoanPensionInput {
  plan: StudentLoanToolPlan;
  /** Also repaying a postgraduate loan, a further share of pay. Ignored when `plan` is that loan. */
  alsoPostgrad: boolean;
  salary: number | null;
  balance: number | null;
  /** Less take-home pay a month, pounds. */
  monthly: number | null;
  region: UkTaxRegion;
}

/** Starting values: examples, never anyone's saved figures. */
export const STUDENT_LOAN_PENSION_EXAMPLE = {
  plan: "plan2",
  alsoPostgrad: false,
  salary: 38_000,
  balance: 45_000,
  monthly: 100,
  region: "ENGLAND_NI_WALES",
} as const satisfies StudentLoanPensionInput;

/** One use of the money, over one tax year. Both have the same fields, in the same order. */
export interface StudentLoanPensionSide {
  lessTakeHome: number;
  extraToLoan: number;
  /** What payroll takes for this loan. */
  repaidFromPay: number;
  /** What payroll takes for the postgraduate loan as well; null when there is none. */
  postgradRepaidFromPay: number | null;
  intoPension: number;
  /** This loan's balance after the year's payments, with no interest added. */
  loanLeft: number;
}

export type StudentLoanPensionState =
  /** No rates or threshold published for the year, or a year that collects nothing on the plan. */
  | { kind: "notice"; notice: string }
  /** Salary, balance or the monthly amount is blank: not known, which is not £0. */
  | { kind: "needsFigures" }
  /** From April 2029 salary sacrifice above a limit carries National Insurance, not worked out here. */
  | { kind: "rulesChanged" }
  | { kind: "nothingOwed" }
  /** The loan would be paid off within the year, so a full year's payment would be too much. */
  | { kind: "clearedWithinYear" }
  /** The whole salary given up would not cover the amount. */
  | { kind: "payTooLow" }
  | {
      kind: "estimate";
      plan: StudentLoanToolPlan;
      loan: StudentLoanPensionSide;
      pension: StudentLoanPensionSide;
      writeOffYears: number;
      threshold: number;
      ratePercent: number;
      /** The postgraduate loan's own terms, when it is repaid as well. */
      postgrad: { threshold: number; ratePercent: number } | null;
      unverified: boolean;
    };

export interface StudentLoanPensionTool {
  year: UkTaxYear;
  banner: ToolRatesBanner;
  state: StudentLoanPensionState;
}

export function studentLoanPensionTool(
  input: StudentLoanPensionInput,
  now?: Date,
): StudentLoanPensionTool {
  const { calendarYear, ratesYear, isFallback, kind } = getUkTaxYearContext(now);
  return {
    year: ratesYear,
    banner: { show: isFallback || kind === "provisional", isFallback, kind, calendarYear },
    state:
      getUkCalendarDate(now ?? new Date()) >= SACRIFICE_LIMIT_FROM
        ? { kind: "rulesChanged" }
        : compareForYear(input, ratesYear),
  };
}

/** A UK calendar date, so the change is at midnight on the UK clock and not in UTC. */
const SACRIFICE_LIMIT_FROM = UK_SCHEDULED_RULES["ni.salarySacrificePensionCap2029"].effectiveFrom;

function compareForYear(input: StudentLoanPensionInput, year: UkTaxYear): StudentLoanPensionState {
  const { plan, region } = input;
  if (input.salary === null || input.balance === null || !input.monthly) {
    return { kind: "needsFigures" };
  }
  const salary = floorAtZero(input.salary);
  const balance = floorAtZero(input.balance);
  const extra = floorAtZero(input.monthly) * 12;
  if (balance === 0) {
    return { kind: "nothingOwed" };
  }

  const checked = scenarioWithPublishedRates({ taxYear: year, region, salary });
  if (checked.status === "refused") {
    return { kind: "notice", notice: checked.refusal.notice };
  }
  const loan = evaluateUkStudentLoanOrRefusal(plan, salary, balance, year);
  if (loan.status === "refused") {
    return { kind: "notice", notice: loan.refusal.notice };
  }
  if (loan.evaluation.noRepaymentDue) {
    return { kind: "notice", notice: loan.evaluation.reasoning };
  }

  const alsoPostgrad = input.alsoPostgrad && plan !== "postgrad";
  const scenario: UkIncomeScenario = {
    taxYear: year,
    region,
    salary,
    studentLoans: alsoPostgrad ? [plan, "postgrad"] : [plan],
  };
  const before = computeUkTakeHome(scenario);
  const repaidBefore = before.studentLoanByPlan[plan] ?? 0;
  if (balance < repaidBefore + extra) {
    return { kind: "clearedWithinYear" };
  }
  const contribution = pensionForTakeHome(scenario, extra);
  if (contribution === null) {
    return { kind: "payTooLow" };
  }
  const after = computeUkTakeHome({
    ...scenario,
    pension: { method: "salary-sacrifice", amount: contribution },
  });
  const repaidAfter = after.studentLoanByPlan[plan] ?? 0;
  const postgrad = (repaid: number | undefined) => (alsoPostgrad ? (repaid ?? 0) : null);
  const postgradTerms = alsoPostgrad
    ? evaluateUkStudentLoanOrRefusal("postgrad", salary, balance, year)
    : null;
  return {
    kind: "estimate",
    plan,
    loan: {
      lessTakeHome: extra,
      extraToLoan: extra,
      repaidFromPay: repaidBefore,
      postgradRepaidFromPay: postgrad(before.studentLoanByPlan.postgrad),
      intoPension: 0,
      loanLeft: roundPence(balance - repaidBefore - extra),
    },
    pension: {
      lessTakeHome: roundPence(before.takeHome - after.takeHome),
      extraToLoan: 0,
      repaidFromPay: repaidAfter,
      postgradRepaidFromPay: postgrad(after.studentLoanByPlan.postgrad),
      intoPension: contribution,
      loanLeft: roundPence(balance - repaidAfter),
    },
    writeOffYears: loan.evaluation.writeOffYears,
    threshold: loan.evaluation.threshold,
    ratePercent: Math.round(loan.evaluation.rate),
    postgrad:
      postgradTerms?.status === "known"
        ? {
            threshold: postgradTerms.evaluation.threshold,
            ratePercent: Math.round(postgradTerms.evaluation.rate),
          }
        : null,
    unverified: before.isUnverifiedEstimate || after.isUnverifiedEstimate,
  };
}
