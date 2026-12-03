import { type BudgetPageRows, selectBudgetPageFromRows } from "./budget-page.js";
import {
  buildDebtFreeDateWorking,
  buildDebtMinimumsWorking,
  compareAvalancheAndSnowball,
} from "./debt-payoff.js";
import type { FigureWorking } from "./figure-working.js";
import { type Figure, isFigureKnown } from "./picture/figure.js";
import type { BudgetTotals } from "./picture/selectors/budget-totals.js";
import {
  buildConsumerDebtWorking,
  selectConsumerDebtTotal,
  selectDebtTotals,
} from "./picture/selectors/portfolio-totals.js";
import { PortfolioSnapshot, type RawAccount, type RawAccountDetail } from "./portfolio.js";
import type {
  AvalancheVsSnowballComparison,
  DebtItem,
  PayoffResult,
  PromoRevertAssumption,
} from "./types.js";

/**
 * The Debt page's figures and rules (E12 S11): the sums and decisions web's Debt page made outside
 * the engine, moved here so web and the mobile app's Debt screen call one function each. Facts
 * and figures only: the words stay with each app's copy, apart from the payoff duration, which
 * both apps say the same way.
 */

/** A debt row as the page lists it: the payoff item plus what its edit form needs. */
export interface DebtPageDebt extends DebtItem {
  /** The stored amount owed, the whole of it (a joint debt's row holds only the user's share). */
  wholeBalance?: number;
  /** The stored monthly payment, the whole of it, when one is saved above £0. */
  wholeMinimumPayment?: number;
  ownership?: string | null;
  sharePercent?: number | null;
}

/**
 * The page's debts, straight from the liability accounts. Each row's minimum is at the user's
 * share; the edit form also gets the whole stored balance and payment and the ownership, so a
 * joint debt is edited and saved whole (SD-7).
 */
export function debtPageDebts(
  accounts: readonly RawAccount[] | null | undefined,
  details: readonly RawAccountDetail[] | null | undefined,
): DebtPageDebt[] {
  const rows = accounts ?? [];
  return new PortfolioSnapshot([...rows], [...(details ?? [])]).toDebtItems().map((item) => {
    const saved = rows.find((a) => String(a.id) === item.id);
    if (!saved) return item;
    const stored = Number(saved.monthlyContribution);
    const wholeBalance = Math.abs(Number(saved.balance));
    return {
      ...item,
      ...(Number.isFinite(wholeBalance) ? { wholeBalance } : {}),
      ownership: (saved.ownership as string | null | undefined) ?? null,
      sharePercent: (saved.sharePercent as number | null | undefined) ?? null,
      ...(saved.monthlyContribution !== null &&
      saved.monthlyContribution !== undefined &&
      Number.isFinite(stored) &&
      stored > 0
        ? { wholeMinimumPayment: stored }
        : {}),
    };
  });
}

/** The saved figures above the what-if: the hero, the strip and the one prompt. */
export interface DebtPageFigures {
  hasDebts: boolean;
  debtCount: number;
  /** The payoff set's balance, always positive: the what-if chart's first point. */
  payoffBalance: number;
  /** The hero: the picture's consumer debt, so an overdrawn current account counts here too. */
  totalDebt: number;
  /** The saved minimum payments, added up. */
  monthlyMinimumTotal: number;
  /** Debts with no saved APR, in list order: the prompt counts them and opens the first. */
  missingAprIds: string[];
  /** Any APR missing: an unset APR is modelled as 0%, which would invent dates and savings. */
  aprUnknown: boolean;
  /** Any minimum payment an estimate rather than a stored figure. */
  minimumEstimated: boolean;
  /** Current accounts below zero: a count, the amount is `consumerDebtTotal`. */
  overdrawnCurrentCount: number;
  /** The debt-free date on minimum payments only, an estimate. */
  debtFreeDate: string;
  /** False when the minimum payments never clear the debts. */
  payoffAchievable: boolean;
  /** Debts charged the assumed rate after a 0% deal ends in that schedule. */
  promoRevertAssumed: PromoRevertAssumption[];
  /** Explained-figure workings built from the same debt calculation. */
  workings: {
    totalDebt: FigureWorking;
    debtFreeDate: FigureWorking;
    monthlyMinimumTotal: FigureWorking;
  };
}

/** The inputs `selectDebtPage` reads: the page's debts and the saved account rows. */
export interface DebtPageInput {
  debts: readonly DebtItem[];
  accounts:
    | readonly {
        id?: unknown;
        name?: unknown;
        type?: unknown;
        balance?: unknown;
        ownership?: unknown;
        sharePercent?: unknown;
      }[]
    | null
    | undefined;
  /** The picture's consumer debt (cards, loans and overdrawn current accounts), when known. */
  totalDebt?: number | null;
  /** Explained-figure working from the calculation that produced `totalDebt` (Law 16). */
  totalDebtWorking?: FigureWorking | null;
}

function buildPayoffBalanceWorking(
  debts: readonly Pick<DebtItem, "id" | "name" | "balance" | "balanceGbp">[],
  total: number,
): FigureWorking {
  return {
    kind: "sum",
    figureLabel: "total you owe",
    parts: debts
      .map((d) => ({
        labelKey: d.id,
        label: d.name,
        sign: "+" as const,
        amount: Math.abs(d.balance ?? d.balanceGbp ?? 0),
      }))
      .filter((part) => part.amount > 0),
    total: Math.abs(total),
    resultLabel: "you owe in total",
    notes: ["Student loans and mortgages are left out."],
  };
}

export function selectDebtPage({
  debts,
  accounts,
  totalDebt,
  totalDebtWorking,
}: DebtPageInput): DebtPageFigures {
  const payoffBalance = debts.reduce((sum, d) => sum + Math.abs(d.balance ?? 0), 0);
  const missingAprIds = debts.filter((d) => d.aprKnown === false).map((d) => d.id);
  const saved = compareAvalancheAndSnowball([...debts], 0).minimumOnly;
  const resolvedTotalDebt = Math.abs(totalDebt ?? payoffBalance);
  const monthlyMinimumTotal = debts.reduce((sum, d) => sum + (d.minimumPayment ?? 0), 0);
  const minimumEstimated = debts.some((d) => d.minimumPaymentEstimated === true);
  const payoffAchievable = saved.payoffAchievable !== false;
  const promoRevertAssumed = saved.promoRevertAssumed ?? [];

  let resolvedTotalDebtWorking: FigureWorking;
  if (totalDebtWorking) {
    resolvedTotalDebtWorking = { ...totalDebtWorking, figureLabel: "total you owe" };
  } else if (totalDebt != null && Array.isArray(accounts) && accounts.length > 0) {
    const fromSnapshot = buildConsumerDebtWorking(
      new PortfolioSnapshot(accounts as RawAccount[], []),
      "total you owe",
    );
    if (fromSnapshot?.kind === "sum" && Math.abs(fromSnapshot.total - resolvedTotalDebt) <= 0.015) {
      resolvedTotalDebtWorking = fromSnapshot;
    } else {
      resolvedTotalDebtWorking = buildPayoffBalanceWorking(debts, resolvedTotalDebt);
    }
  } else {
    resolvedTotalDebtWorking = buildPayoffBalanceWorking(debts, resolvedTotalDebt);
  }

  return {
    hasDebts: debts.length > 0,
    debtCount: debts.length,
    payoffBalance,
    totalDebt: resolvedTotalDebt,
    monthlyMinimumTotal,
    missingAprIds,
    aprUnknown: missingAprIds.length > 0,
    minimumEstimated,
    overdrawnCurrentCount: Array.isArray(accounts)
      ? accounts.filter((a) => a?.type === "Current" && Number(a.balance) < 0).length
      : 0,
    debtFreeDate: saved.debtFreeDate,
    payoffAchievable,
    promoRevertAssumed,
    workings: {
      totalDebt: resolvedTotalDebtWorking,
      debtFreeDate: buildDebtFreeDateWorking({
        payoffAchievable,
        debtFreeDate: saved.debtFreeDate,
        monthlyMinimumTotal,
        promoRevertAssumed: promoRevertAssumed.length > 0,
        minimumEstimated,
      }),
      monthlyMinimumTotal: buildDebtMinimumsWorking({
        debts,
        monthlyMinimumTotal,
        minimumEstimated,
      }),
    },
  };
}

/**
 * What the budget leaves over each month for the what-if, and what that figure leaves out (a
 * student loan plan with no published threshold), said beside it. Null with no budget income.
 */
export function debtLeftOver(budget: Figure<BudgetTotals>): {
  monthlySurplus: number | null;
  monthlySurplusLeavesOut: string | null;
} {
  const known = isFigureKnown(budget) ? budget.value : null;
  return {
    monthlySurplus: known?.hasIncome ? known.surplus : null,
    monthlySurplusLeavesOut:
      known?.hasIncome && budget.status === "known"
        ? (budget.assumptions?.join(" ") ?? null)
        : null,
  };
}

/**
 * The what-if's announced outcome: the debt-free date and total interest at the chosen extra
 * payment, or null (nothing announced) at £0, unmodified, with an APR unknown or a minimum
 * estimated (the figures would be invented), or when the payments never clear the debts.
 */
export function debtScenarioOutcome(input: {
  hasDebts: boolean;
  isModified: boolean;
  extraPayment: number;
  aprUnknown: boolean;
  minimumEstimated: boolean;
  active: PayoffResult;
}): { debtFreeDate: string; totalInterest: number } | null {
  const { hasDebts, isModified, extraPayment, aprUnknown, minimumEstimated, active } = input;
  return hasDebts &&
    isModified &&
    extraPayment > 0 &&
    !aprUnknown &&
    !minimumEstimated &&
    active.payoffAchievable !== false
    ? { debtFreeDate: active.debtFreeDate, totalInterest: active.totalInterest }
    : null;
}

/**
 * A payoff duration in plain English (copy guide 4.3): under 24 months as months ("18 months"),
 * from 24 months as years and months ("3 years 4 months").
 */
export const formatPayoffDuration = (totalMonths: number): string => {
  const months = Math.max(0, Math.round(Number.isFinite(totalMonths) ? totalMonths : 0));
  const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"}`;
  if (months < 24) return plural(months, "month");
  const years = Math.floor(months / 12);
  const rest = months % 12;
  return rest === 0 ? plural(years, "year") : `${plural(years, "year")} ${plural(rest, "month")}`;
};

/** Interest in the first 12 months of a payoff schedule (the "interest this year" estimate). */
export const interestInFirstYear = (
  schedule: ReadonlyArray<{ month: number; totalInterestPaidThisMonth: number }>,
): number =>
  schedule
    .filter((m) => m.month >= 1 && m.month <= 12)
    .reduce((sum, m) => sum + m.totalInterestPaidThisMonth, 0);

export type PayoffOrder = "avalanche" | "snowball";

/**
 * The what-if's "Use the left over" amount: what the budget leaves over each month, never below
 * £0 (0 with no budget), and the extra payment the button sets, to the pound (E12 S11, moved from
 * web's `PayExtraTool` so both apps work it out the same way).
 */
export function payExtraLeftOver(monthlySurplus: number | null): {
  leftOver: number;
  useTarget: number;
} {
  const leftOver = Math.max(0, monthlySurplus ?? 0);
  return { leftOver, useTarget: Math.round(leftOver) };
}

/** One point on the payoff chart: the debt left in that month, whole pounds. */
export interface PayExtraRow {
  month: number;
  scenario: number;
  /** Minimum payments only, or null once that schedule ends without clearing the debt. */
  minimum: number | null;
}

/** The what-if's change, as the result block states it; each app says it in its own words. */
export type PayExtraOutcome =
  | { kind: "not-paid-off" }
  | { kind: "paid-off-in"; months: number }
  | { kind: "sooner"; months: number }
  | { kind: "same" };

export interface PayExtra {
  active: PayoffResult;
  baseline: PayoffResult;
  /** The chosen order clears the debts at these payments. */
  paidOff: boolean;
  /** Both orders end the same way (one debt, or debts that clear in the same months). */
  sameResult: boolean;
  /** Months sooner than minimum payments only; 0 when minimum payments never clear them. */
  monthsSooner: number;
  /** Interest saved against minimum payments only, never below 0. */
  interestLess: number;
  /** An extra payment above £0, so the minimum-only line is shown beside it. */
  showBaseline: boolean;
  /** "Interest this year", whole pounds: on minimum payments, and with the extra payment. */
  interestYearMinimum: number;
  interestYearScenario: number;
  outcome: PayExtraOutcome;
  /** The chart's points, month 0 to the longer schedule (at most 360 months). */
  rows: PayExtraRow[];
  /** The data table: a row every 12 months and at the end. */
  yearRows: PayExtraRow[];
}

/** Longest chart run, so a never-paid-off minimum line does not squash the scenario line. */
const MAX_CHART_MONTHS = 360;

const achievable = (result: PayoffResult): boolean => result.payoffAchievable !== false;

const balanceAt = (result: PayoffResult, month: number): number | null => {
  const row = result.monthlySchedule.find((m) => m.month === month);
  if (row) return Math.max(0, row.totalBalance);
  return achievable(result) && month > result.months ? 0 : null;
};

/**
 * The pay-extra what-if's figures from the comparison at the chosen extra payment: the change,
 * the interest figures and the chart and table rows. Scenario state only, never saved data.
 */
export function selectPayExtra(input: {
  comparison: AvalancheVsSnowballComparison;
  strategy: PayoffOrder;
  extraPayment: number;
  /** Total balance of the debts in the payoff plan today: the chart's first point. */
  startBalance: number;
}): PayExtra {
  const { comparison, strategy, extraPayment, startBalance } = input;
  const active = strategy === "avalanche" ? comparison.avalanche : comparison.snowball;
  const baseline = comparison.minimumOnly;
  const paidOff = achievable(active);
  const sameResult =
    comparison.avalanche.months === comparison.snowball.months &&
    Math.round(comparison.avalanche.totalInterest) ===
      Math.round(comparison.snowball.totalInterest) &&
    achievable(comparison.avalanche) === achievable(comparison.snowball);
  const monthsSooner = achievable(baseline) ? Math.max(0, baseline.months - active.months) : 0;
  const showBaseline = extraPayment > 0;

  const outcome: PayExtraOutcome = !paidOff
    ? { kind: "not-paid-off" }
    : !achievable(baseline)
      ? { kind: "paid-off-in", months: active.months }
      : monthsSooner > 0
        ? { kind: "sooner", months: monthsSooner }
        : { kind: "same" };

  const lastScenario = paidOff ? active.months : active.monthlySchedule.length;
  const lastBaseline = showBaseline
    ? achievable(baseline)
      ? baseline.months
      : baseline.monthlySchedule.length
    : 0;
  const length = Math.min(MAX_CHART_MONTHS, Math.max(lastScenario, lastBaseline));
  const start = Math.max(0, startBalance);
  const rows: PayExtraRow[] = [
    { month: 0, scenario: Math.round(start), minimum: Math.round(start) },
  ];
  for (let month = 1; month <= length; month += 1) {
    const minimum = balanceAt(baseline, month);
    rows.push({
      month,
      scenario: Math.round(balanceAt(active, month) ?? 0),
      minimum: minimum === null ? null : Math.round(minimum),
    });
  }

  return {
    active,
    baseline,
    paidOff,
    sameResult,
    monthsSooner,
    interestLess: Math.max(0, baseline.totalInterest - active.totalInterest),
    showBaseline,
    interestYearMinimum: Math.round(interestInFirstYear(baseline.monthlySchedule)),
    interestYearScenario: Math.round(interestInFirstYear(active.monthlySchedule)),
    outcome,
    rows,
    yearRows: rows.filter((r) => r.month % 12 === 0 || r.month === rows.length - 1),
  };
}

/** The saved rows the mobile app reads, as the API returns them. */
export type DebtPageRows = BudgetPageRows;

/** The Debt page from the API rows: the one call the mobile app's Debt screen makes. */
export interface DebtPage extends DebtPageFigures {
  debts: DebtPageDebt[];
  /** What the budget leaves over each month, or null with no budget income. */
  monthlySurplus: number | null;
  monthlySurplusLeavesOut: string | null;
  /** Home's "What you owe": with no debt account, what the overdrawn sentence states. */
  consumerDebtTotal: number | null;
  /** The minimum-only, avalanche and snowball schedules at no extra payment. */
  savedComparison: AvalancheVsSnowballComparison;
}

export function selectDebtPageFromRows(rows: DebtPageRows): DebtPage {
  const accounts = Array.isArray(rows.accounts) ? [...rows.accounts] : [];
  const details = Array.isArray(rows.details) ? [...rows.details] : [];
  const snapshot = new PortfolioSnapshot(accounts, details);
  const debts = debtPageDebts(accounts, details);
  const budget = selectBudgetPageFromRows({
    profile: rows.profile,
    accounts,
    details,
    budgetEntries: rows.budgetEntries,
    today: rows.today,
  }).budget;
  const debtTotals = selectDebtTotals(snapshot);
  return {
    ...selectDebtPage({
      debts,
      accounts,
      totalDebt: debtTotals.consumerDebt,
      totalDebtWorking: debtTotals.consumerDebtWorking,
    }),
    ...debtLeftOver(budget),
    debts,
    consumerDebtTotal: selectConsumerDebtTotal(snapshot),
    savedComparison: compareAvalancheAndSnowball(debts, 0),
  };
}
