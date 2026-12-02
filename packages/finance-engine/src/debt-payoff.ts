import {
  calculateDebtSchedule,
  filterConsumerDebts,
  normalizeDebtItem,
} from "./debt-payoff-core.js";
import { STUDENT_LOAN_WRITE_OFF_YEARS } from "./tax-rules.js";
import type {
  DebtItem,
  DebtPayoffStrategy,
  DebtToWealthBridgePoint,
  StudentLoanEvaluationResult,
} from "./types.js";
import { toStudentLoanPlanKey } from "./uk-tax.js";
import {
  calculateStudentLoanRepayment,
  getUkTaxYearRules,
  isStudentLoanRepayable,
  resolveUkTaxYear,
  roundPence,
  studentLoanThresholdRefusal,
  type UkRefusal,
} from "./uk-tax-year.js";

export * from "./debt-payoff-core.js";

/** "2025/26" as a sentence says it (COPY-GUIDE 4.3): "2025 to 2026". */
const taxYearInWords = (taxYear: string): string => {
  const start = Number.parseInt(taxYear.slice(0, 4), 10);
  return `${start} to ${start + 1}`;
};

/**
 * The student loan estimate's line when the plan's threshold for the year is not published. The
 * estimate is the repayment itself, so "repayments are not included" does not fit here.
 */
export const studentLoanEstimateNotPublishedNotice = (taxYear: string): string =>
  `The ${taxYear} repayment threshold for this student loan plan is not published yet, so there is no estimate for this year.`;

/** The student loan estimate, or the refusal when the plan has no published threshold for the year. */
export type StudentLoanEvaluationOutcome =
  | { status: "known"; evaluation: StudentLoanEvaluationResult }
  | { status: "refused"; refusal: UkRefusal };

/**
 * evaluateUkStudentLoan without the throw for a refused plan (Plan 1 and Plan 4 in 2027/28): the
 * plan's threshold is not published, so there is no estimate, never a carried-forward one. The
 * refusal's notice is the estimate's own line (studentLoanEstimateNotPublishedNotice).
 */
export function evaluateUkStudentLoanOrRefusal(
  plan: "plan1" | "plan2" | "plan4" | "plan5" | "postgrad" | string,
  annualSalary: number,
  currentBalance: number,
  taxYear: string = resolveUkTaxYear(),
): StudentLoanEvaluationOutcome {
  const year = resolveUkTaxYear(taxYear);
  const key = toStudentLoanPlanKey(plan) ?? "plan2";
  const refusal = studentLoanThresholdRefusal(getUkTaxYearRules(year), key);
  if (refusal) {
    return {
      status: "refused",
      refusal: { ...refusal, notice: studentLoanEstimateNotPublishedNotice(refusal.taxYear) },
    };
  }
  return {
    status: "known",
    evaluation: evaluateUkStudentLoan(plan, annualSalary, currentBalance, year),
  };
}

/**
 * UK Student Loan Evaluation (Plans 1, 2, 4, 5 & Postgraduate). Throws UnsupportedUkTaxYearError
 * for a plan with no threshold for the year; callers with a user's plan use
 * evaluateUkStudentLoanOrRefusal instead.
 */
export function evaluateUkStudentLoan(
  plan: "plan1" | "plan2" | "plan4" | "plan5" | "postgrad" | string,
  annualSalary: number,
  currentBalance: number,
  taxYear: string = resolveUkTaxYear(),
): StudentLoanEvaluationResult {
  const rules = getUkTaxYearRules(resolveUkTaxYear(taxYear));

  // PLAN_2 and plan2 spellings agree; an unrecognised plan falls back to Plan 2 (as before).
  const key = toStudentLoanPlanKey(plan) ?? "plan2";
  const entry = rules.studentLoans.plans[key];
  // calculateStudentLoanRepayment throws UnsupportedUkTaxYearError if the plan has no
  // verified entry for this year (e.g. Plan 4 in 2020/21).
  const annualRepayment = calculateStudentLoanRepayment(annualSalary, key, rules);
  const cfg = {
    threshold: entry!.threshold,
    rate: entry!.rate,
    writeOffYears: STUDENT_LOAN_WRITE_OFF_YEARS[key],
  };
  const monthlyRepayment = roundPence(annualRepayment / 12);

  const interestAccumulation = currentBalance * 0.065;
  // Nothing left to repay is not "written off first".
  const nothingOwed = currentBalance <= 0;
  const willLikelyRepayBeforeWriteOff =
    nothingOwed ||
    (annualRepayment > interestAccumulation * 1.5 &&
      currentBalance < annualRepayment * (cfg.writeOffYears / 2));

  // The rules' one fact (Plan 5 before 2026/27): nothing is collected this year, so the line says
  // that rather than an estimate built on a threshold nobody paid against.
  const noRepaymentDue = !isStudentLoanRepayable(rules, key);

  const reasoning = noRepaymentDue
    ? `No ${entry!.name} repayments were due in the ${taxYearInWords(rules.year)} tax year.`
    : nothingOwed
      ? "There is no balance left to repay."
      : willLikelyRepayBeforeWriteOff
        ? `Estimate: repayments of £${Math.round(annualRepayment).toLocaleString("en-GB")} a year pay off the £${Math.round(currentBalance).toLocaleString("en-GB")} balance. That is before it would be written off after ${cfg.writeOffYears} years.`
        : `Estimate: repayments of £${Math.round(annualRepayment).toLocaleString("en-GB")} a year do not pay off the £${Math.round(currentBalance).toLocaleString("en-GB")} balance. What is left is written off after ${cfg.writeOffYears} years.`;

  return {
    plan: key,
    annualRepayment,
    monthlyRepayment,
    threshold: cfg.threshold,
    rate: cfg.rate * 100,
    writeOffYears: cfg.writeOffYears,
    willLikelyRepayBeforeWriteOff,
    projectedOutcome: willLikelyRepayBeforeWriteOff
      ? "repaid_before_write_off"
      : "written_off_first",
    noRepaymentDue,
    reasoning,
  };
}

/**
 * The "Redirect Surplus to Wealth" Bridge Chart.
 */
export function calculateDebtToWealthBridge(
  debts: DebtItem[],
  extraMonthlyPayment = 50,
  investmentAnnualReturnPct = 6.0,
  postDebtYears = 5,
  strategy: DebtPayoffStrategy = "AVALANCHE",
): DebtToWealthBridgePoint[] {
  const normalized = debts.map((d) => normalizeDebtItem(d));
  // The same schedule as the payoff-order comparison, so "debts cleared after" always agrees.
  const payoff = calculateDebtSchedule(normalized, extraMonthlyPayment, strategy);
  const payoffMonths = payoff.monthsToPayoff;
  const commercialDebts = filterConsumerDebts(normalized).consumerDebts;
  const totalMin = commercialDebts.reduce((sum, d) => sum + d.minimumPaymentGbp, 0);
  const monthlyFreedCash = totalMin + extraMonthlyPayment;

  const monthlyGrowthRate = investmentAnnualReturnPct / 100 / 12;
  const postDebtMonths = postDebtYears * 12;
  const totalHorizonMonths = payoffMonths + postDebtMonths;

  const points: DebtToWealthBridgePoint[] = [];
  let currentWealth = 0;

  for (let m = 0; m <= totalHorizonMonths; m++) {
    const isPost = m > payoffMonths;
    let debtRemaining = 0;

    if (m === 0) {
      debtRemaining = commercialDebts.reduce((sum, d) => sum + d.balanceGbp, 0);
    } else if (m <= payoffMonths) {
      const scheduleEntry = payoff.schedule[m - 1];
      debtRemaining = scheduleEntry ? scheduleEntry.remainingDebtGbp : 0;
    } else {
      debtRemaining = 0;
      currentWealth = (currentWealth + monthlyFreedCash) * (1 + monthlyGrowthRate);
    }

    if (m === 0 || m === payoffMonths || m % 3 === 0 || m === totalHorizonMonths) {
      points.push({
        month: m,
        yearNumber: Math.round((m / 12) * 10) / 10,
        debtRemaining: Math.round(debtRemaining),
        wealthAccumulated: Math.round(currentWealth),
        isPostDebtFree: isPost,
      });
    }
  }

  return points;
}

/**
 * The month the bridge's debts are cleared, or null when they are not cleared within the schedule.
 * Points after the payoff month are sampled every 3 months, so the first post-debt-free point is
 * not the payoff month: the payoff month is the last point still counted as paying off debt.
 */
export function bridgePayoffMonth(points: readonly DebtToWealthBridgePoint[]): number | null {
  const hasPostDebtFree = points.some((p) => p.isPostDebtFree);
  const lastPaying = [...points].reverse().find((p) => !p.isPostDebtFree);
  // The engine caps the schedule, so a post-debt-free point alone does not prove the debt cleared.
  if (!hasPostDebtFree || !lastPaying || lastPaying.debtRemaining !== 0) return null;
  return lastPaying.month;
}
