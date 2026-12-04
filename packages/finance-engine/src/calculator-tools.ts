/**
 * The Calculators tools' rules outside the engine's sums (E12 S14): each tool's input limits,
 * starting examples, the floors and clamps on typed values, and which result, caption and
 * announcement each set of inputs shows. Web's calculators (`packages/ui/src/calculators`) and
 * the mobile Calculators screens read them from here, so both show the same figures. The words
 * stay with each app's copy; this file hands over state keys and figures only.
 *
 * This file holds the four debt and mortgage tools. The tax tools are in
 * `calculator-tools-tax.ts` and the pay rise tool in `calculator-tools-pay-rise.ts`.
 */

import {
  calculateOverdraftCost,
  calculateZeroPercentCliff,
  compareAvalancheAndSnowball,
} from "./debt-payoff.js";
import { calculateMortgageVsIsa } from "./mortgage.js";
import type {
  AvalancheVsSnowballComparison,
  DebtItem,
  MortgageVsIsaResult,
  PayoffResult,
  ZeroPercentCliffResult,
} from "./types.js";

/** One input's range and step. A typed value outside the range is held at its edge. */
export interface ToolLimit {
  readonly min: number;
  readonly max: number;
  readonly step: number;
}

/** A typed amount: an empty field counts as 0, and below 0 is held at 0. */
export const floorAtZero = (value: number | null | undefined): number => Math.max(0, value ?? 0);

/** A typed value held inside its limit (S14 ruling 8: above the limit is held at the limit). */
export const holdAtLimit = (value: number, limit: ToolLimit): number =>
  Math.min(limit.max, Math.max(limit.min, value));

/** A whole number inside its limit: rounded, and an empty or zero entry reads as the minimum. */
const wholeWithin = (value: number | null | undefined, limit: ToolLimit): number =>
  Math.min(limit.max, Math.max(limit.min, Math.round(value ?? 0) || limit.min));

// ---------------------------------------------------------------------------------------------
// Overdraft

export const OVERDRAFT_LIMITS = {
  balance: { min: 0, max: 25_000, step: 50 },
  rate: { min: 0, max: 60, step: 0.1 },
} as const satisfies Record<string, ToolLimit>;

/** Starting values: examples, never anyone's saved figures. */
export const OVERDRAFT_EXAMPLE = { balance: 1200, rate: 39.9 } as const;

export interface OverdraftToolInput {
  balance: number | null;
  rate: number | null;
}

export interface OverdraftTool {
  inputs: { balance: number; rate: number };
  annualCost: number;
  monthlyCost: number;
}

/** A year's interest on an arranged overdraft. Inputs below 0 are held at 0, so the cost never is. */
export function overdraftTool(input: OverdraftToolInput): OverdraftTool {
  const balance = floorAtZero(input.balance);
  const rate = floorAtZero(input.rate);
  const cost = calculateOverdraftCost(balance, rate);
  return {
    inputs: { balance, rate },
    annualCost: cost.annualPoundCost,
    monthlyCost: cost.monthlyPoundCost,
  };
}

// ---------------------------------------------------------------------------------------------
// 0% balance transfer

export const ZERO_PERCENT_LIMITS = {
  balance: { min: 0, max: 20_000, step: 50 },
  months: { min: 1, max: 48, step: 1 },
  rate: { min: 0, max: 60, step: 0.1 },
} as const satisfies Record<string, ToolLimit>;

export const ZERO_PERCENT_EXAMPLE = { balance: 3600, months: 18, rate: 24.9 } as const;

/** Months left on the deal: whole, from 1 to 48; an empty or zero entry reads as 1. */
export const zeroPercentMonths = (months: number | null | undefined): number =>
  wholeWithin(months, ZERO_PERCENT_LIMITS.months);

export interface ZeroPercentToolInput {
  balance: number | null;
  months: number | null;
  rate: number | null;
}

/** The caption under "Left after minimum payments". */
export type ZeroPercentLeftCaption = "nothingOwed" | "minimumClears" | "atMinimum";

export type ZeroPercentAnnouncement =
  | { kind: "nothingOwed" }
  | { kind: "payment"; monthlyPayment: number };

export interface ZeroPercentTool {
  inputs: { balance: number; months: number; rate: number };
  cliff: ZeroPercentCliffResult;
  nothingOwed: boolean;
  /** The minimum payment alone clears the balance before the deal ends. */
  minimumClears: boolean;
  leftCaption: ZeroPercentLeftCaption;
  /** The first-year interest card shows only when the minimum leaves something. */
  showInterest: boolean;
  announcement: ZeroPercentAnnouncement;
}

export function zeroPercentTool(input: ZeroPercentToolInput): ZeroPercentTool {
  const balance = floorAtZero(input.balance);
  const months = zeroPercentMonths(input.months);
  const rate = floorAtZero(input.rate);
  const cliff = calculateZeroPercentCliff(balance, months, rate);
  const minimumClears = cliff.balanceRemainingIfMinimum <= 0;
  const nothingOwed = balance <= 0;
  return {
    inputs: { balance, months, rate },
    cliff,
    nothingOwed,
    minimumClears,
    leftCaption: nothingOwed ? "nothingOwed" : minimumClears ? "minimumClears" : "atMinimum",
    showInterest: !minimumClears,
    announcement: nothingOwed
      ? { kind: "nothingOwed" }
      : { kind: "payment", monthlyPayment: cliff.requiredMonthlyPayment },
  };
}

// ---------------------------------------------------------------------------------------------
// Overpay the mortgage or save in an ISA

export const MORTGAGE_ISA_LIMITS = {
  balance: { min: 0, max: 1_000_000, step: 5000 },
  rate: { min: 0, max: 15, step: 0.05 },
  extra: { min: 0, max: 3000, step: 25 },
  isaGrowth: { min: 0, max: 15, step: 0.25 },
  termYears: { min: 1, max: 40, step: 1 },
} as const satisfies Record<string, ToolLimit>;

export const MORTGAGE_ISA_EXAMPLE = {
  balance: 240_000,
  rate: 4.5,
  extra: 350,
  isaGrowth: 7,
  termYears: 20,
} as const;

/** Years left on the mortgage: whole, from 1 to 40; an empty or zero entry reads as 1. */
export const mortgageTermYears = (years: number | null | undefined): number =>
  wholeWithin(years, MORTGAGE_ISA_LIMITS.termYears);

export interface MortgageVsIsaToolInput {
  balance: number | null;
  rate: number | null;
  extra: number | null;
  isaGrowth: number | null;
  termYears: number | null;
}

/** The caption under the interest saved: no balance, no extra payment, or the saving. */
export type MortgageInterestCaption = "noBalance" | "noExtra" | "saved";

export interface MortgageVsIsaTool {
  inputs: { balance: number; rate: number; extra: number; isaGrowth: number; termYears: number };
  result: MortgageVsIsaResult;
  /**
   * The size of the difference between ISA growth and interest saved, shown under one fixed
   * label so neither option is named as the larger.
   */
  difference: number;
  /** The explainer opens with how much sooner the mortgage is paid off. */
  showSooner: boolean;
  interestCaption: MortgageInterestCaption;
}

export function mortgageVsIsaTool(input: MortgageVsIsaToolInput): MortgageVsIsaTool {
  const balance = floorAtZero(input.balance);
  const rate = floorAtZero(input.rate);
  const extra = floorAtZero(input.extra);
  const isaGrowth = floorAtZero(input.isaGrowth);
  const termYears = mortgageTermYears(input.termYears);
  const result = calculateMortgageVsIsa(balance, rate, termYears, extra, isaGrowth);
  return {
    inputs: { balance, rate, extra, isaGrowth, termYears },
    result,
    difference: Math.abs(result.netWealthDelta),
    showSooner: balance > 0 && extra > 0 && result.monthsShaved > 0,
    interestCaption: balance <= 0 ? "noBalance" : extra <= 0 ? "noExtra" : "saved",
  };
}

// ---------------------------------------------------------------------------------------------
// Debt payoff methods compared

export const DEBT_METHODS_LIMITS = {
  balance: { min: 0, max: Number.POSITIVE_INFINITY, step: 1 },
  minimum: { min: 0, max: Number.POSITIVE_INFINITY, step: 1 },
  rate: { min: 0, max: 100, step: 0.1 },
  extra: { min: 0, max: 1000, step: 10 },
} as const satisfies Record<string, ToolLimit>;

export const DEBT_METHODS_MAX_DEBTS = 6;

/** One debt as typed. An empty field is null: "not set" on screen, nothing in the sums. */
export interface DebtMethodsRow {
  id: string;
  /** Shown after "Debt n:" for the starting examples; a debt the visitor adds has none. */
  kind?: string;
  type: DebtItem["type"];
  balance: number | null;
  apr: number | null;
  minimum: number | null;
}

/**
 * Starting examples where the two orders differ: the smaller debt has the lower rate, so
 * smallest balance first and highest rate first pay them off in opposite orders and give
 * different answers (RESCORE Appendix B, debt item 1).
 */
export const DEBT_METHODS_EXAMPLE_DEBTS: ReadonlyArray<DebtMethodsRow> = [
  { id: "d1", kind: "credit card", type: "credit_card", balance: 4500, apr: 24.9, minimum: 115 },
  { id: "d2", kind: "personal loan", type: "loan", balance: 1500, apr: 6.9, minimum: 60 },
];

export const DEBT_METHODS_EXAMPLE_EXTRA = 75;

/** A typed balance or minimum: empty stays empty, below 0 is held at 0. */
export const debtRowAmount = (value: number | null): number | null =>
  value === null ? null : Math.max(0, value);

/** A typed rate: empty stays empty, otherwise held from 0% to 100%. */
export const debtRowRate = (value: number | null): number | null =>
  value === null ? null : Math.min(DEBT_METHODS_LIMITS.rate.max, Math.max(0, value));

/** Another debt can be added while fewer than six are listed. */
export const canAddDebt = (count: number): boolean => count < DEBT_METHODS_MAX_DEBTS;

/** A debt can be removed while more than one is listed. */
export const canRemoveDebt = (count: number): boolean => count > 1;

/** A debt the visitor adds: nothing filled in. */
export const newDebtRow = (id: string): DebtMethodsRow => ({
  id,
  type: "other",
  balance: null,
  apr: null,
  minimum: null,
});

/** The rows as the engine takes them: empty fields count as 0 and the rate is capped at 100%. */
export function debtMethodsEngineDebts(rows: ReadonlyArray<DebtMethodsRow>): Array<DebtItem> {
  return rows.map((row, index) => ({
    id: row.id,
    name: row.kind ?? `debt ${index + 1}`,
    balance: floorAtZero(row.balance),
    apr: Math.min(DEBT_METHODS_LIMITS.rate.max, floorAtZero(row.apr)),
    minimumPayment: floorAtZero(row.minimum),
    type: row.type,
  }));
}

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/**
 * Copy guide 4.3: the tool's "Time to pay off" column. Up to and including 24 months reads as
 * months; longer reads as years and months. (The Debt page's `formatPayoffDuration` reads 24
 * months as "2 years"; the tool's words are kept as web shows them.)
 */
export const debtMethodsPayoffDuration = (months: number): string => {
  if (months <= 24) {
    return plural(months, "month");
  }
  const years = Math.floor(months / 12);
  const rest = months % 12;
  return rest === 0 ? plural(years, "year") : `${plural(years, "year")} ${plural(rest, "month")}`;
};

/** The headline date and which caption sits under it. */
export type DebtMethodsDate =
  | { kind: "nothingOwed" }
  | { kind: "notPaidOff" }
  | { kind: "same"; date: string }
  | { kind: "avalancheSooner"; date: string; otherDate: string }
  | { kind: "snowballSooner"; date: string; otherDate: string };

/** One method's total interest card. */
export type DebtMethodCard =
  | { kind: "nothingOwed"; totalInterest: number }
  | { kind: "paidOff"; totalInterest: number }
  | { kind: "notPaidOff" };

export type DebtMethodsAnnouncement = "nothingOwed" | "notPaidOff" | "both";

/** Which announcement the comparison reads: nothing owed first, then either method not paid off. */
export function debtMethodsAnnouncement(
  comparison: { avalanche: PayoffResult; snowball: PayoffResult },
  nothingOwed = false,
): DebtMethodsAnnouncement {
  if (nothingOwed) {
    return "nothingOwed";
  }
  if (!comparison.avalanche.payoffAchievable || !comparison.snowball.payoffAchievable) {
    return "notPaidOff";
  }
  return "both";
}

export interface DebtMethodsToolInput {
  debts: ReadonlyArray<DebtMethodsRow>;
  extraPayment: number | null;
}

export interface DebtMethodsTool {
  engineDebts: Array<DebtItem>;
  extraPayment: number;
  comparison: AvalancheVsSnowballComparison;
  bothPaidOff: boolean;
  totalDebt: number;
  nothingOwed: boolean;
  date: DebtMethodsDate;
  avalanche: DebtMethodCard;
  snowball: DebtMethodCard;
  /** "Show details" lists both methods only when both are paid off and something is owed. */
  showDetails: boolean;
  announcement: DebtMethodsAnnouncement;
}

/** One method's interest card: nothing owed, its total interest, or not paid off. */
export const debtMethodCard = (result: PayoffResult, nothingOwed: boolean): DebtMethodCard =>
  nothingOwed
    ? { kind: "nothingOwed", totalInterest: result.totalInterest }
    : result.payoffAchievable
      ? { kind: "paidOff", totalInterest: result.totalInterest }
      : { kind: "notPaidOff" };

/** The headline date and its caption: nothing owed, not paid off, or the earlier method's date. */
export function debtMethodsDate(
  comparison: { avalanche: PayoffResult; snowball: PayoffResult },
  nothingOwed: boolean,
): DebtMethodsDate {
  const { avalanche, snowball } = comparison;
  if (nothingOwed) {
    return { kind: "nothingOwed" };
  }
  if (!avalanche.payoffAchievable || !snowball.payoffAchievable) {
    return { kind: "notPaidOff" };
  }
  if (avalanche.months === snowball.months) {
    return { kind: "same", date: avalanche.debtFreeDate };
  }
  return avalanche.months < snowball.months
    ? { kind: "avalancheSooner", date: avalanche.debtFreeDate, otherDate: snowball.debtFreeDate }
    : { kind: "snowballSooner", date: snowball.debtFreeDate, otherDate: avalanche.debtFreeDate };
}

export function debtMethodsTool(input: DebtMethodsToolInput): DebtMethodsTool {
  const engineDebts = debtMethodsEngineDebts(input.debts);
  const extraPayment = floorAtZero(input.extraPayment);
  const comparison = compareAvalancheAndSnowball(engineDebts, extraPayment);
  const { avalanche, snowball } = comparison;
  const bothPaidOff = avalanche.payoffAchievable === true && snowball.payoffAchievable === true;
  const totalDebt = engineDebts.reduce((sum, d) => sum + (d.balance ?? 0), 0);
  const nothingOwed = totalDebt <= 0;
  return {
    engineDebts,
    extraPayment,
    comparison,
    bothPaidOff,
    totalDebt,
    nothingOwed,
    date: debtMethodsDate(comparison, nothingOwed),
    avalanche: debtMethodCard(avalanche, nothingOwed),
    snowball: debtMethodCard(snowball, nothingOwed),
    showDetails: bothPaidOff && !nothingOwed,
    announcement: debtMethodsAnnouncement(comparison, nothingOwed),
  };
}
