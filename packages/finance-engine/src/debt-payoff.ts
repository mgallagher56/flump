import { currencySymbol } from "@flump/format";
import { formatWorkingPounds } from "./figure-working.js";
import type { FigureWorking, FigureWorkingPart } from "./figure-working.js";
import { STUDENT_LOAN_WRITE_OFF_YEARS, studentLoanInterestPercent } from "./tax-rules.js";
import type {
  AvalancheVsSnowballComparison,
  CarFinanceBalloonResult,
  CrossoverMonth,
  DebtItem,
  DebtPayoffOutcome,
  DebtPayoffResult,
  DebtPayoffStrategy,
  DebtScheduleMonth,
  DebtScheduleMonthPayment,
  DebtToWealthBridgePoint,
  DebtUnachievableReason,
  NormalizedDebtItem,
  OverdraftCostResult,
  PayoffResult,
  PayoffScheduleMonth,
  PromoCliffAlert,
  StudentLoanEvaluationResult,
  ZeroPercentCliffResult,
} from "./types.js";
import { addUkCalendarMonths, UnsupportedUkTaxYearError } from "./uk-tax-year-calendar.js";
import {
  calculateStudentLoanRepayment,
  getUkCalendarDate,
  getUkTaxYearRules,
  isStudentLoanRepayable,
  resolveUkTaxYear,
  roundPence,
  studentLoanThresholdRefusal,
} from "./uk-tax-year.js";
import type { UkRefusal } from "./uk-tax-year.js";
import { toStudentLoanPlanKey } from "./uk-tax.js";

/**
 * The APR assumed once a 0% deal ends when no rate for after the deal is saved. An assumption,
 * not a rule: lenders set their own rates, and 24.9% is a typical UK credit card purchase rate.
 * Wherever it is applied the result says so (`revertAprAssumed`, `promoRevertAssumed`), so the
 * user and any AI client are told.
 */
export const ASSUMED_PROMO_REVERT_APR_PCT = 24.9;

/** The rate after a 0% deal ends: the saved revert APR when it is a finite number (0 counts). */
export function resolvePromoRevertApr(revertApr: number | undefined): {
  aprPct: number;
  assumed: boolean;
} {
  return typeof revertApr === "number" && Number.isFinite(revertApr)
    ? { aprPct: revertApr, assumed: false }
    : { aprPct: ASSUMED_PROMO_REVERT_APR_PCT, assumed: true };
}

export interface DebtPayoffOptions {
  strategy?: DebtPayoffStrategy;
  monthlyExtraBudgetGbp?: number;
  expectedIsaAnnualReturnPct?: number; // default 6%
  referenceDate?: Date;
  maxMonths?: number;
}

/**
 * Normalizes any DebtItem variation to ensure canonical field presence.
 */
export function normalizeDebtItem(
  item: Partial<DebtItem> & { id: string; name: string },
): NormalizedDebtItem {
  const balanceGbp = item.balanceGbp ?? item.balance ?? 0;
  const interestRateApr = item.interestRateApr ?? item.apr ?? 0;
  const minimumPaymentGbp = item.minimumPaymentGbp ?? item.minimumPayment ?? 0;
  const debtType = item.debtType ?? item.type ?? "other";

  return {
    id: item.id,
    name: item.name,
    balanceGbp,
    interestRateApr,
    minimumPaymentGbp,
    debtType,
    promoAprExpiryDate: item.promoAprExpiryDate,
    revertApr: item.revertApr,
    creditLimitGbp: item.creditLimitGbp,
    balance: balanceGbp,
    apr: interestRateApr,
    minimumPayment: minimumPaymentGbp,
    type: debtType,
    promotionalExpiryMonths: item.promotionalExpiryMonths,
    balloonPayment: item.balloonPayment,
    studentLoanPlan: item.studentLoanPlan,
    aprKnown: item.aprKnown,
    minimumPaymentEstimated: item.minimumPaymentEstimated,
  };
}

/**
 * Filter out UK Student Loans from consumer debt payoff calculations.
 * In the UK, Student Loans are income-contingent graduate taxes collected via PAYE,
 * not commercial debts with standard default risks.
 */
export function filterConsumerDebts(debts: Array<DebtItem>): {
  consumerDebts: Array<NormalizedDebtItem>;
  excludedStudentLoans: Array<NormalizedDebtItem>;
} {
  const consumerDebts: Array<NormalizedDebtItem> = [];
  const excludedStudentLoans: Array<NormalizedDebtItem> = [];

  for (const raw of debts) {
    const d = normalizeDebtItem(raw);
    if (d.debtType === "student_loan" || d.id.toLowerCase().includes("student_loan")) {
      excludedStudentLoans.push(d);
    } else {
      consumerDebts.push(d);
    }
  }

  return { consumerDebts, excludedStudentLoans };
}

/**
 * Sorts active debts according to strategy:
 * - AVALANCHE: highest APR first. Overdrafts (~35-39.9%) and cards nearing expiry are prioritized.
 * - SNOWBALL: smallest balance first for fastest quick wins.
 */
export function sortDebtsByStrategy(
  debts: Array<{ id: string; name: string; balance: number; apr: number; aprKnown?: boolean }>,
  strategy: DebtPayoffStrategy,
): Array<{ id: string; name: string; balance: number; apr: number; aprKnown?: boolean }> {
  return [...debts].sort((a, b) => {
    if (strategy === "AVALANCHE") {
      // Debts with an unset APR go last until the APR is entered.
      const aUnknown = a.aprKnown === false;
      const bUnknown = b.aprKnown === false;
      if (aUnknown !== bUnknown) {
        return aUnknown ? 1 : -1;
      }
      if (b.apr !== a.apr) {
        return b.apr - a.apr;
      }
      return a.balance - b.balance;
    }
    // SNOWBALL
    if (a.balance !== b.balance) {
      return a.balance - b.balance;
    }
    return b.apr - a.apr;
  });
}

function formatMonthYear(date: Date): string {
  return new Date(`${getUkCalendarDate(date).slice(0, 7)}-01T00:00:00Z`).toLocaleDateString(
    "en-GB",
    { month: "long", year: "numeric", timeZone: "UTC" },
  );
}

function formatYearMonth(date: Date): string {
  return getUkCalendarDate(date).slice(0, 7);
}

/**
 * Calculate 0% Promotional Balance Transfer Cliff metrics.
 */
export function analyzePromoCliff(
  rawDebt: DebtItem,
  projectedPayoffMonthIndex: number,
  referenceDate: Date,
): PromoCliffAlert | null {
  const debt = normalizeDebtItem(rawDebt);
  if (!debt.promoAprExpiryDate) {
    return null;
  }

  const promoExpiry = new Date(debt.promoAprExpiryDate);
  const diffMs = promoExpiry.getTime() - referenceDate.getTime();
  const monthsUntilCliff = Math.max(1, Math.round(diffMs / (1000 * 60 * 60 * 24 * 30.4375)));

  const requiredMonthlyToClearBeforeCliff =
    Math.round((debt.balanceGbp / monthsUntilCliff) * 100) / 100;
  const hasCliffRisk = projectedPayoffMonthIndex > monthsUntilCliff;

  // Estimate balance at expiry if paying standard minimums
  const minimumMonthly = Math.max(0, debt.minimumPaymentGbp);
  const projectedBalanceAtExpiry = Math.max(0, debt.balanceGbp - minimumMonthly * monthsUntilCliff);

  const projectedPayoffDate = addUkCalendarMonths(referenceDate, projectedPayoffMonthIndex);
  const revert = resolvePromoRevertApr(debt.revertApr);

  return {
    debtId: debt.id,
    debtName: debt.name,
    promoExpiryDate: debt.promoAprExpiryDate,
    projectedPayoffDate: formatMonthYear(projectedPayoffDate),
    projectedBalanceAtExpiryGbp: Math.round(projectedBalanceAtExpiry * 100) / 100,
    revertApr: revert.aprPct,
    revertAprAssumed: revert.assumed,
    requiredMonthlyToClearBeforeCliff,
    hasCliffRisk,
  };
}

/**
 * Generates the 5-year (60 month) post-debt ISA wealth crossover projection.
 */
export function projectCrossoverWealth(
  totalMonthlyPaymentGbp: number,
  debtFreeDate: Date,
  annualIsaReturnPct = 6.0,
): Array<CrossoverMonth> {
  const monthlyRate = (1 + annualIsaReturnPct / 100) ** (1 / 12) - 1;
  const projection: Array<CrossoverMonth> = [];

  let accumulatedWealth = 0;
  let totalContributed = 0;

  for (let m = 1; m <= 60; m++) {
    const curDate = addUkCalendarMonths(debtFreeDate, m);
    totalContributed += totalMonthlyPaymentGbp;
    // Compound previous balance + new contribution
    accumulatedWealth = (accumulatedWealth + totalMonthlyPaymentGbp) * (1 + monthlyRate);
    const interestEarned = Math.max(0, accumulatedWealth - totalContributed);

    projection.push({
      monthIndex: m,
      calendarDate: formatYearMonth(curDate),
      monthlyContributionGbp: Math.round(totalMonthlyPaymentGbp),
      totalContributedGbp: Math.round(totalContributed),
      projectedWealthGbp: Math.round(accumulatedWealth),
      interestEarnedGbp: Math.round(interestEarned),
    });
  }

  return projection;
}

interface SimDebtState {
  id: string;
  name: string;
  balance: number;
  apr: number;
  aprKnown?: boolean;
  minimumPayment: number;
  promoExpiryDate?: string;
  revertApr?: number;
  monthPaidOff?: number;
  /** True once a month was charged at the assumed rate because no revert APR is saved. */
  revertAssumedApplied?: boolean;
}

/** Internal shared simulation core (main run and minimum-only baseline). No recursion. */
interface DebtSimulation {
  schedule: Array<DebtScheduleMonth>;
  totalInterestPaid: number;
  month: number;
  displayDate: Date;
  activeDebts: Array<SimDebtState>;
  totalMonthlyCommitment: number;
  remainingGbp: number;
  firstQuickWinDate?: string;
  firstQuickWinDebtName?: string;
  firstQuickWinMonth?: number;
}

export function debtMonthInterest(
  debt: Pick<SimDebtState, "balance" | "apr" | "promoExpiryDate" | "revertApr">,
  onDate: Date,
): { interest: number; revertAssumed: boolean } {
  // Before a 0% deal ends the stored APR applies. From the end date on, the saved revert
  // APR applies, or the assumed rate when none is saved (0 is a saved rate).
  // onDate is 12:00 UTC on the month's UK date and a 'YYYY-MM-DD' end parses to 00:00 UTC, so
  // this compares the dates. An end that does not parse (NaN) never ends the deal.
  const dealEnded =
    debt.promoExpiryDate !== undefined &&
    debt.promoExpiryDate !== "" &&
    onDate.getTime() >= new Date(debt.promoExpiryDate).getTime();
  const revert = dealEnded ? resolvePromoRevertApr(debt.revertApr) : null;
  const apr = revert ? Math.max(0, revert.aprPct) : debt.apr;
  return {
    interest: Math.round(debt.balance * (apr / 100 / 12) * 100) / 100,
    revertAssumed: revert?.assumed ?? false,
  };
}

function simulateSchedule(
  consumerDebts: Array<NormalizedDebtItem>,
  monthlyExtraBudgetGbp: number,
  strategy: DebtPayoffStrategy,
  referenceDate: Date,
  maxMonths: number,
  rolloverFreedMinimums = true,
): DebtSimulation {
  // Track active balances

  const activeDebts: Array<SimDebtState> = consumerDebts.map((d) => ({
    id: d.id,
    name: d.name,
    balance: Math.max(0, d.balanceGbp),
    apr: Math.max(0, d.interestRateApr),
    aprKnown: d.aprKnown,
    minimumPayment: Math.max(0, d.minimumPaymentGbp),
    promoExpiryDate: d.promoAprExpiryDate,
    revertApr: d.revertApr,
  }));

  const totalMinimumPayment = activeDebts.reduce((sum, d) => sum + d.minimumPayment, 0);
  const totalMonthlyCommitment = totalMinimumPayment + Math.max(0, monthlyExtraBudgetGbp);

  const schedule: Array<DebtScheduleMonth> = [];
  let totalInterestPaid = 0;
  let firstQuickWinDate: string | undefined;
  let firstQuickWinDebtName: string | undefined;
  let firstQuickWinMonth: number | undefined;

  // Month n falls on the UK start date plus n calendar months, stepped from the start each
  // time with the day clamped (31 January, 28 February, 31 March), so no month is skipped.
  // Before month 1 it is the start itself; every reader takes its UK date.
  let displayDate = referenceDate;

  let month = 0;
  while (month < maxMonths) {
    month++;
    displayDate = addUkCalendarMonths(referenceDate, month);

    const remainingDebts = activeDebts.filter((d) => d.balance > 0.01);
    if (remainingDebts.length === 0) {
      month--;
      break;
    }

    // Sort remaining debts for this month according to strategy
    const sortedRemaining = sortDebtsByStrategy(remainingDebts, strategy);

    // First: compute interest and mandatory minimum payments
    let availableBudgetThisMonth = totalMonthlyCommitment;
    const monthPayments: Array<DebtScheduleMonthPayment> = [];
    let monthTotalInterest = 0;
    let monthTotalPaid = 0;
    // Per debt this month: the balance before interest, the interest charged and the money paid.
    // A payment covers the month's interest first, so principal = paid - interest (negative when
    // the payment does not cover the interest and the balance grows).
    const openingById = new Map<string, number>();
    const interestById = new Map<string, number>();
    const paidById = new Map<string, number>();

    // Apply monthly interest
    for (const d of remainingDebts) {
      openingById.set(d.id, d.balance);
      const { interest, revertAssumed } = debtMonthInterest(d, displayDate);
      if (revertAssumed) {
        d.revertAssumedApplied = true;
      }
      interestById.set(d.id, interest);
      d.balance += interest;
      totalInterestPaid += interest;
      monthTotalInterest += interest;
    }

    // Pay minimums on all debts
    for (const d of remainingDebts) {
      const minPayment = Math.min(d.balance, d.minimumPayment);
      d.balance -= minPayment;
      availableBudgetThisMonth -= minPayment;
      monthTotalPaid += minPayment;
      paidById.set(d.id, minPayment);
      const interestCharged = interestById.get(d.id) ?? 0;

      monthPayments.push({
        debtId: d.id,
        debtName: d.name,
        startingBalanceGbp: Math.round((openingById.get(d.id) ?? 0) * 100) / 100,
        interestChargedGbp: Math.round(interestCharged * 100) / 100,
        principalPaidGbp: Math.round((minPayment - interestCharged) * 100) / 100,
        endingBalanceGbp: Math.round(d.balance * 100) / 100,
        isPaidOff: d.balance <= 0.01,
      });

      if (d.balance <= 0.01 && !d.monthPaidOff) {
        d.monthPaidOff = month;
        if (!firstQuickWinDate) {
          firstQuickWinDate = formatMonthYear(displayDate);
          firstQuickWinDebtName = d.name;
          firstQuickWinMonth = month;
        }
      }
    }

    // Allocate any extra available budget to priority target debt(s)
    // Minimum-only baseline (rollover off): freed minimums are not redirected to any debt.
    if (rolloverFreedMinimums && availableBudgetThisMonth > 0) {
      for (const target of sortedRemaining) {
        const debtObj = activeDebts.find((x) => x.id === target.id);
        if (!debtObj || debtObj.balance <= 0.01) {
          continue;
        }

        const extraToPay = Math.min(debtObj.balance, availableBudgetThisMonth);
        debtObj.balance -= extraToPay;
        availableBudgetThisMonth -= extraToPay;
        monthTotalPaid += extraToPay;
        // Each debt takes extra at most once a month, so this is its whole payment.
        const paidSoFar = (paidById.get(debtObj.id) ?? 0) + extraToPay;

        const paymentRecord = monthPayments.find((p) => p.debtId === debtObj.id);
        if (paymentRecord) {
          paymentRecord.principalPaidGbp =
            Math.round((paidSoFar - (interestById.get(debtObj.id) ?? 0)) * 100) / 100;
          paymentRecord.endingBalanceGbp = Math.round(debtObj.balance * 100) / 100;
          paymentRecord.isPaidOff = debtObj.balance <= 0.01;
        }

        if (debtObj.balance <= 0.01 && !debtObj.monthPaidOff) {
          debtObj.monthPaidOff = month;
          if (!firstQuickWinDate) {
            firstQuickWinDate = formatMonthYear(displayDate);
            firstQuickWinDebtName = debtObj.name;
            firstQuickWinMonth = month;
          }
        }

        if (availableBudgetThisMonth <= 0.01) {
          break;
        }
      }
    }

    const currentTotalRemaining = activeDebts.reduce((sum, d) => sum + Math.max(0, d.balance), 0);

    schedule.push({
      monthIndex: month,
      calendarDate: formatYearMonth(displayDate),
      totalPaymentsGbp: Math.round(monthTotalPaid * 100) / 100,
      totalInterestGbp: Math.round(monthTotalInterest * 100) / 100,
      totalPrincipalGbp: Math.round((monthTotalPaid - monthTotalInterest) * 100) / 100,
      remainingDebtGbp: Math.round(currentTotalRemaining * 100) / 100,
      payments: monthPayments,
    });

    if (currentTotalRemaining <= 0.01) {
      break;
    }
  }

  const remainingGbp = activeDebts.reduce((sum, d) => sum + Math.max(0, d.balance), 0);
  return {
    schedule,
    totalInterestPaid,
    month,
    displayDate,
    activeDebts,
    totalMonthlyCommitment,
    remainingGbp,
    firstQuickWinDate,
    firstQuickWinDebtName,
    firstQuickWinMonth,
  };
}

/** How far a schedule runs before it stops with debt still owed. */
const DEFAULT_MAX_MONTHS = 360;

/** PayoffResult.debtFreeDate is a string; this label stands in when payoff is not achievable. */
const NOT_ACHIEVABLE_LABEL = "Not paid off at these payments";

/**
 * Core Debt Payoff Schedule Generator (Snowball & Avalanche).
 */
export function calculateDebtSchedule(
  debts: Array<DebtItem>,
  monthlyExtraBudgetGbp = 0,
  strategy: DebtPayoffStrategy = "AVALANCHE",
  options: DebtPayoffOptions = {},
): DebtPayoffResult {
  const { consumerDebts } = filterConsumerDebts(debts);
  const referenceDate = options.referenceDate ?? new Date();
  const maxMonths = options.maxMonths ?? DEFAULT_MAX_MONTHS;
  const expectedReturn = options.expectedIsaAnnualReturnPct ?? 6.0;

  const totalStartingDebt = consumerDebts.reduce((sum, d) => sum + Math.max(0, d.balanceGbp), 0);

  if (totalStartingDebt <= 0 || consumerDebts.length === 0) {
    const crossover = projectCrossoverWealth(monthlyExtraBudgetGbp, referenceDate, expectedReturn);
    return {
      strategy,
      totalStartingDebtGbp: 0,
      totalInterestPaidGbp: 0,
      monthsToPayoff: 0,
      debtFreeDate: formatMonthYear(referenceDate),
      payoffAchievable: true,
      interestSavedVsMinimumGbp: 0,
      promoCliffAlerts: [],
      promoRevertAssumed: [],
      schedule: [],
      crossoverProjection: crossover,
      fiveYearPostDebtWealthGbp: crossover.at(-1)?.projectedWealthGbp ?? 0,
    };
  }

  const main = simulateSchedule(
    consumerDebts,
    monthlyExtraBudgetGbp,
    strategy,
    referenceDate,
    maxMonths,
  );
  const {
    schedule,
    totalInterestPaid,
    month,
    displayDate,
    activeDebts,
    totalMonthlyCommitment,
    firstQuickWinDate,
    firstQuickWinDebtName,
    firstQuickWinMonth,
  } = main;

  const debtFreeDateFormatted = formatMonthYear(displayDate);

  // Debts charged the assumed rate in at least one month of this schedule.
  const promoRevertAssumed = activeDebts
    .filter((d) => d.revertAssumedApplied === true)
    .map((d) => ({ debtId: d.id, aprPct: ASSUMED_PROMO_REVERT_APR_PCT }));

  // Analyze promo cliffs
  const promoCliffAlerts: Array<PromoCliffAlert> = [];
  for (const d of consumerDebts) {
    if (d.promoAprExpiryDate) {
      const activeState = activeDebts.find((x) => x.id === d.id);
      const payoffMonth = activeState?.monthPaidOff ?? month;
      const alert = analyzePromoCliff(d, payoffMonth, referenceDate);
      if (alert) {
        promoCliffAlerts.push(alert);
      }
    }
  }

  // Interest saved vs paying minimums only: simulate a true minimum-only baseline with the
  // same engine (zero extra budget, no rollover: each debt pays only its own minimum until
  // it clears). simulateSchedule never computes a baseline itself, so there is no recursion. If the baseline never clears within maxMonths, its interest
  // is the interest accrued up to the cap, so the saving is a lower bound.
  const baseline = simulateSchedule(consumerDebts, 0, strategy, referenceDate, maxMonths, false);
  const interestSavedVsMinimum = Math.max(
    0,
    Math.round((baseline.totalInterestPaid - totalInterestPaid) * 100) / 100,
  );

  // Achievability: the loop ends either cleared or capped at maxMonths. If capped, the
  // balance is growing when the final month did not reduce the total outstanding.
  let outcome: DebtPayoffOutcome = { payoffAchievable: true, debtFreeDate: debtFreeDateFormatted };
  if (main.remainingGbp > 0.01) {
    const previousRemaining =
      schedule.length >= 2 ? (schedule.at(-2)?.remainingDebtGbp ?? 0) : totalStartingDebt;
    const lastRemaining = schedule.at(-1)?.remainingDebtGbp ?? main.remainingGbp;
    outcome = {
      payoffAchievable: false,
      debtFreeDate: null,
      unachievableReason:
        lastRemaining >= previousRemaining ? "BALANCE_GROWING" : "MAX_MONTHS_REACHED",
    };
  }

  // 5-Year Crossover projection starting at month M+1
  const crossoverProjection = projectCrossoverWealth(
    totalMonthlyCommitment,
    displayDate,
    expectedReturn,
  );
  const fiveYearPostDebtWealth = crossoverProjection.at(-1)?.projectedWealthGbp ?? 0;

  return {
    strategy,
    totalStartingDebtGbp: Math.round(totalStartingDebt * 100) / 100,
    totalInterestPaidGbp: Math.round(totalInterestPaid * 100) / 100,
    monthsToPayoff: month,
    ...outcome,
    firstQuickWinDate,
    firstQuickWinDebtName,
    firstQuickWinMonth,
    interestSavedVsMinimumGbp: interestSavedVsMinimum,
    promoCliffAlerts,
    promoRevertAssumed,
    schedule,
    crossoverProjection,
    fiveYearPostDebtWealthGbp: fiveYearPostDebtWealth,
  };
}

/**
 * Convenience alias for Avalanche payoff simulation.
 */
export function calculateAvalanche(debts: Array<DebtItem>, extraMonthlyPayment = 0): PayoffResult {
  const normalized = debts.map((d) => normalizeDebtItem(d));
  const res = calculateDebtSchedule(normalized, extraMonthlyPayment, "AVALANCHE");

  const monthlySchedule: Array<PayoffScheduleMonth> = res.schedule.map((s) => {
    const debtBalances: Record<string, number> = {};
    const paymentsMade: Record<string, number> = {};
    s.payments.forEach((p) => {
      debtBalances[p.debtId] = p.endingBalanceGbp;
      paymentsMade[p.debtId] = Math.round((p.principalPaidGbp + p.interestChargedGbp) * 100) / 100;
    });
    return {
      month: s.monthIndex,
      debtBalances,
      totalBalance: s.remainingDebtGbp,
      totalInterestPaidThisMonth: s.totalInterestGbp,
      cumulativeInterest: 0,
      paymentsMade,
    };
  });

  return {
    months: res.monthsToPayoff,
    debtFreeDate: res.debtFreeDate ?? NOT_ACHIEVABLE_LABEL,
    payoffAchievable: res.payoffAchievable,
    unachievableReason: res.unachievableReason,
    totalInterest: res.totalInterestPaidGbp,
    totalPaid: Math.round((res.totalStartingDebtGbp + res.totalInterestPaidGbp) * 100) / 100,
    quickWinDebtName: res.firstQuickWinDebtName,
    quickWinMonths: res.firstQuickWinMonth,
    promoRevertAssumed: res.promoRevertAssumed,
    monthlySchedule,
  };
}

/**
 * Convenience alias for Snowball payoff simulation.
 */
export function calculateSnowball(debts: Array<DebtItem>, extraMonthlyPayment = 0): PayoffResult {
  const normalized = debts.map((d) => normalizeDebtItem(d));
  const res = calculateDebtSchedule(normalized, extraMonthlyPayment, "SNOWBALL");

  const monthlySchedule: Array<PayoffScheduleMonth> = res.schedule.map((s) => {
    const debtBalances: Record<string, number> = {};
    const paymentsMade: Record<string, number> = {};
    s.payments.forEach((p) => {
      debtBalances[p.debtId] = p.endingBalanceGbp;
      paymentsMade[p.debtId] = Math.round((p.principalPaidGbp + p.interestChargedGbp) * 100) / 100;
    });
    return {
      month: s.monthIndex,
      debtBalances,
      totalBalance: s.remainingDebtGbp,
      totalInterestPaidThisMonth: s.totalInterestGbp,
      cumulativeInterest: 0,
      paymentsMade,
    };
  });

  return {
    months: res.monthsToPayoff,
    debtFreeDate: res.debtFreeDate ?? NOT_ACHIEVABLE_LABEL,
    payoffAchievable: res.payoffAchievable,
    unachievableReason: res.unachievableReason,
    totalInterest: res.totalInterestPaidGbp,
    totalPaid: Math.round((res.totalStartingDebtGbp + res.totalInterestPaidGbp) * 100) / 100,
    quickWinDebtName: res.firstQuickWinDebtName,
    quickWinMonths: res.firstQuickWinMonth,
    promoRevertAssumed: res.promoRevertAssumed,
    monthlySchedule,
  };
}

/**
 * Minimum-only payoff calculation baseline.
 */
export function calculateMinimumOnly(debts: Array<DebtItem>): PayoffResult {
  return calculateAvalanche(debts, 0);
}

/**
 * Compares Avalanche and Snowball payoff strategies side by side.
 */
export function compareAvalancheAndSnowball(
  debts: Array<DebtItem>,
  extraMonthlyPayment = 50,
): AvalancheVsSnowballComparison {
  const avalanche = calculateAvalanche(debts, extraMonthlyPayment);
  const snowball = calculateSnowball(debts, extraMonthlyPayment);
  const minimumOnly = calculateMinimumOnly(debts);

  const interestSavedAvalancheVsMin = Math.max(
    0,
    minimumOnly.totalInterest - avalanche.totalInterest,
  );
  const monthsShavedAvalancheVsMin = Math.max(0, minimumOnly.months - avalanche.months);
  const interestSavedAvalancheVsSnowball = Math.max(
    0,
    snowball.totalInterest - avalanche.totalInterest,
  );

  const quickWinText = snowball.quickWinDebtName
    ? `Smallest balance first (snowball): ${snowball.quickWinDebtName} is paid off first`
    : "Smallest balance first (snowball): the smallest balance is paid off first";

  return {
    avalanche,
    snowball,
    minimumOnly,
    interestSavedAvalancheVsMin: Math.round(interestSavedAvalancheVsMin * 100) / 100,
    monthsShavedAvalancheVsMin,
    interestSavedAvalancheVsSnowball: Math.round(interestSavedAvalancheVsSnowball * 100) / 100,
    snowballFirstWinDescription: quickWinText,
  };
}

/**
 * 0% Balance Transfer Promotional Cliff Tracker.
 */
export function calculateZeroPercentCliff(
  balance: number,
  monthsRemaining: number,
  revertApr = ASSUMED_PROMO_REVERT_APR_PCT,
  currentMonthlyPayment = 0,
): ZeroPercentCliffResult {
  if (monthsRemaining <= 0 || balance <= 0) {
    return {
      requiredMonthlyPayment: balance,
      balanceRemainingIfMinimum: balance,
      penaltyInterestFirstYearIfUnpaid: Math.round(balance * (revertApr / 100) * 100) / 100,
      daysRemaining: 0,
      alertRequired: true,
    };
  }

  const requiredMonthlyPayment = Math.round((balance / monthsRemaining) * 100) / 100;
  const simulatedMin =
    currentMonthlyPayment > 0 ? currentMonthlyPayment : Math.max(balance * 0.02, 25);
  const balanceRemainingIfMinimum = Math.max(
    0,
    Math.round((balance - simulatedMin * monthsRemaining) * 100) / 100,
  );
  const penaltyInterestFirstYearIfUnpaid =
    Math.round(balanceRemainingIfMinimum * (revertApr / 100) * 100) / 100;
  const daysRemaining = Math.max(0, Math.round(monthsRemaining * 30.4375));
  const alertRequired = daysRemaining <= 60 && balanceRemainingIfMinimum > 10;

  return {
    requiredMonthlyPayment,
    balanceRemainingIfMinimum,
    penaltyInterestFirstYearIfUnpaid,
    daysRemaining,
    alertRequired,
  };
}

/**
 * Arranged Overdraft Cost Calculator (UK banks charge EAR ~35% - 39.9%).
 */
export function calculateOverdraftCost(balance: number, earRate = 39.9): OverdraftCostResult {
  if (balance <= 0) {
    return { annualPoundCost: 0, monthlyPoundCost: 0, effectiveApr: earRate };
  }
  const annualPoundCost = Math.round(balance * (earRate / 100) * 100) / 100;
  const monthlyPoundCost = Math.round((annualPoundCost / 12) * 100) / 100;

  return {
    annualPoundCost,
    monthlyPoundCost,
    effectiveApr: earRate,
  };
}

/**
 * PCP / HP Car Finance Balloon Payment Tracker.
 */
export function calculateCarFinanceBalloon(
  monthlyPayment: number,
  monthsRemaining: number,
  balloonAmount: number,
): CarFinanceBalloonResult {
  const safeMonths = Math.max(monthsRemaining, 1);
  const monthlySinkingFundNeeded = Math.round((balloonAmount / safeMonths) * 100) / 100;
  const totalCostOfFinance = Math.round((monthlyPayment * safeMonths + balloonAmount) * 100) / 100;

  return {
    balloonAmount,
    dueMonths: monthsRemaining,
    monthlySinkingFundNeeded,
    totalCostOfFinance,
  };
}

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
  // Unreachable: calculateStudentLoanRepayment has just thrown this same error for a missing entry.
  if (!entry) {
    throw new UnsupportedUkTaxYearError(rules.year, `student loan ${key}`);
  }
  const cfg = {
    threshold: entry.threshold,
    rate: entry.rate,
    writeOffYears: STUDENT_LOAN_WRITE_OFF_YEARS[key],
  };
  const monthlyRepayment = roundPence(annualRepayment / 12);

  // What these repayments clear in the plan's full term, at today's interest and the same pay: the
  // value today of that many equal yearly payments. A bigger balance is written off first.
  const interestPercent = studentLoanInterestPercent(key, annualSalary);
  const interest = interestPercent / 100;
  const clearedInTerm = (annualRepayment * (1 - (1 + interest) ** -cfg.writeOffYears)) / interest;
  // Nothing left to repay is not "written off first".
  const nothingOwed = currentBalance <= 0;
  const willLikelyRepayBeforeWriteOff = nothingOwed || currentBalance <= clearedInTerm;

  // The rules' one fact (Plan 5 before 2026/27): nothing is collected this year, so the line says
  // that rather than an estimate built on a threshold nobody paid against.
  const noRepaymentDue = !isStudentLoanRepayable(rules, key);

  const reasoning = noRepaymentDue
    ? `No ${entry.name} repayments were due in the ${taxYearInWords(rules.year)} tax year.`
    : nothingOwed
      ? "There is no balance left to repay."
      : willLikelyRepayBeforeWriteOff
        ? `Estimate: repayments of ${currencySymbol()}${Math.round(annualRepayment).toLocaleString("en-GB")} a year pay off the ${currencySymbol()}${Math.round(currentBalance).toLocaleString("en-GB")} balance. That is before it would be written off after ${cfg.writeOffYears} years.`
        : `Estimate: repayments of ${currencySymbol()}${Math.round(annualRepayment).toLocaleString("en-GB")} a year do not pay off the ${currencySymbol()}${Math.round(currentBalance).toLocaleString("en-GB")} balance. What is left is written off after ${cfg.writeOffYears} years.`;

  return {
    plan: key,
    annualRepayment,
    monthlyRepayment,
    threshold: cfg.threshold,
    rate: cfg.rate * 100,
    interestPercent: Math.round(interestPercent * 10) / 10,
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
  debts: Array<DebtItem>,
  extraMonthlyPayment = 50,
  investmentAnnualReturnPct = 6.0,
  postDebtYears = 5,
  strategy: DebtPayoffStrategy = "AVALANCHE",
): Array<DebtToWealthBridgePoint> {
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

  const points: Array<DebtToWealthBridgePoint> = [];
  let currentWealth = 0;

  for (let m = 0; m <= totalHorizonMonths; m++) {
    const isPost = m > payoffMonths;
    let debtRemaining: number;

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
export function bridgePayoffMonth(points: ReadonlyArray<DebtToWealthBridgePoint>): number | null {
  const hasPostDebtFree = points.some((p) => p.isPostDebtFree);
  const lastPaying = [...points].reverse().find((p) => !p.isPostDebtFree);
  // The engine caps the schedule, so a post-debt-free point alone does not prove the debt cleared.
  if (!hasPostDebtFree || lastPaying?.debtRemaining !== 0) {
    return null;
  }
  return lastPaying.month;
}

/** The debt-free date, or why there is none. An unset APR is modelled as 0%, so it gives no date. */
export type DebtFreeDateOutcome =
  | { debtFreeDate: string }
  | { noDateReason: DebtUnachievableReason | "APR_UNKNOWN" };

const NO_DATE_AFTER = `${DEFAULT_MAX_MONTHS / 12} years`;

/** Why there is no date: a full sentence, then the result and shorter note of the laid-out form. */
const NO_DATE_WORDS = {
  APR_UNKNOWN: {
    sentence: () => "There is no estimated date, because at least one debt has no APR saved.",
    result: "No estimate",
    note: "At least one debt has no APR saved.",
  },
  BALANCE_GROWING: {
    sentence: (minimums: string) =>
      `At minimum payments of ${minimums} a month, the debt is not paid off within ${NO_DATE_AFTER}, which is as far as this estimate goes. By then, the interest added each month is at least as much as the payments.`,
    result: `Not within ${NO_DATE_AFTER}`,
    note: `After ${NO_DATE_AFTER}, the interest added each month is at least as much as these payments.`,
  },
  MAX_MONTHS_REACHED: {
    sentence: (minimums: string) =>
      `At minimum payments of ${minimums} a month, the debt is not paid off within ${NO_DATE_AFTER}, which is as far as this estimate goes. By then, the total owed is coming down, but it is not all paid off.`,
    result: `Not within ${NO_DATE_AFTER}`,
    note: `After ${NO_DATE_AFTER}, the total owed is coming down, but it is not all paid off. This estimate stops there.`,
  },
};

/** Sentence working for the debt-free date estimate. */
export function buildDebtFreeDateWorking(input: {
  outcome: DebtFreeDateOutcome;
  monthlyMinimumTotal: number;
  promoRevertAssumed: boolean;
  minimumEstimated: boolean;
}): FigureWorking {
  const notes: Array<string> = [];
  // With an APR missing no schedule is shown, so its assumed rate is not said either.
  const aprUnknown =
    "noDateReason" in input.outcome && input.outcome.noDateReason === "APR_UNKNOWN";
  if (input.promoRevertAssumed && !aprUnknown) {
    notes.push(
      `Assumes ${ASSUMED_PROMO_REVERT_APR_PCT}% APR once a 0% deal ends when no revert rate is saved.`,
    );
  }
  if (input.minimumEstimated) {
    notes.push("Where no minimum payment is saved, an estimate is used.");
  }
  const minimums = formatWorkingPounds(input.monthlyMinimumTotal);
  if ("noDateReason" in input.outcome) {
    const words = NO_DATE_WORDS[input.outcome.noDateReason];
    return {
      kind: "formula",
      figureLabel: "debt-free date",
      sentence: words.sentence(minimums),
      lines: [
        {
          label: "Minimum payments a month",
          amount: minimums,
        },
      ],
      result: { label: "Debt-free date", amount: words.result },
      layoutNotes: [words.note, ...notes],
      notes: notes.length > 0 ? notes : undefined,
    };
  }
  const { debtFreeDate } = input.outcome;
  return {
    kind: "formula",
    figureLabel: "debt-free date",
    sentence: `Estimated payoff in ${debtFreeDate} at minimum payments of ${minimums} a month. It is worked out month by month from your saved balances, APRs and minimum payments. It assumes no new borrowing, and a cleared debt's payment moves to the next debt.`,
    lines: [
      {
        label: "Minimum payments a month",
        amount: minimums,
      },
    ],
    result: { label: "Estimated debt-free by", amount: debtFreeDate },
    layoutNotes: [
      "This is worked out each month from your balances and APRs and assumes no new borrowing. A cleared debt's payment moves to the next.",
      ...notes,
    ],
    notes: notes.length > 0 ? notes : undefined,
  };
}

/** Sum working for "Paying each month" across saved and estimated minimum payments. */
export function buildDebtMinimumsWorking(input: {
  debts: ReadonlyArray<
    Pick<
      DebtItem,
      "id" | "name" | "minimumPayment" | "minimumPaymentGbp" | "minimumPaymentEstimated"
    >
  >;
  monthlyMinimumTotal: number;
  minimumEstimated: boolean;
}): FigureWorking {
  const parts: Array<FigureWorkingPart> = input.debts.map((d) => ({
    labelKey: d.id,
    label: d.minimumPaymentEstimated ? `${d.name} (estimated)` : d.name,
    sign: "+",
    amount: d.minimumPayment ?? 0,
  }));
  return {
    kind: "sum",
    figureLabel: "paying each month",
    parts,
    total: input.monthlyMinimumTotal,
    resultLabel: "a month",
    notes: input.minimumEstimated
      ? ["Where no minimum payment is saved, an estimate is used."]
      : undefined,
  };
}
