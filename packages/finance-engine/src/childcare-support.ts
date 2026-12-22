/**
 * UK childcare support as dated rules, and what a family might pay after it. Each figure's official
 * source is in `docs/tax-sources/childcare-support.md`. Nothing here decides who qualifies: the
 * person says which support to include and Flump only does the sum.
 *
 * A new year's figures are one new entry in `CHILDCARE_SUPPORT_RULES`.
 */

import { getUkTaxYearContext } from "./uk-tax-year-calendar.js";
import { roundPence } from "./uk-tax-year.js";

/** Funded hours differ in each of these. Tax-Free Childcare is the same in all four. */
export type ChildcareNation = "england" | "scotland" | "wales" | "northernIreland";

export const CHILDCARE_NATIONS = [
  "england",
  "scotland",
  "wales",
  "northernIreland",
] as const satisfies ReadonlyArray<ChildcareNation>;

export interface ChildcareSupportRules {
  /** Tax-Free Childcare: the government's share of each payment, up to a limit every 3 months. */
  taxFree: { topUpShare: number; quarterlyLimit: number; quarterlyLimitDisabled: number };
  /** Northern Ireland Childcare Subsidy Scheme: a share off the bill, up to a limit each month. */
  niSubsidy: { share: number; monthlyLimit: number; monthlyLimitDisabled: number };
  /** The most funded hours a year for one child in each nation (a week's hours x its weeks). */
  fundedHours: Record<ChildcareNation, number>;
  /** The smaller amount, where a nation has two: England's for everyone, a part-time NI place. */
  smallerFundedHours: { england: number; northernIreland: number };
}

const CHILDCARE_SUPPORT_RULES = {
  "2026/27": {
    taxFree: { topUpShare: 0.2, quarterlyLimit: 500, quarterlyLimitDisabled: 1000 },
    niSubsidy: { share: 0.15, monthlyLimit: 203, monthlyLimitDisabled: 406 },
    // 30 hours x 38 weeks; Scotland's 1,140 a year; 30 x 48; 22.5 x 38.
    fundedHours: { england: 1140, scotland: 1140, wales: 1440, northernIreland: 855 },
    // 15 hours x 38 weeks; 12.5 x 38.
    smallerFundedHours: { england: 570, northernIreland: 475 },
  },
} as const satisfies Record<string, ChildcareSupportRules>;

type ChildcareRulesYear = keyof typeof CHILDCARE_SUPPORT_RULES;

const LATEST_CHILDCARE_RULES_YEAR: ChildcareRulesYear = "2026/27";

export interface ChildcareRulesContext {
  /** The tax year today is in. */
  calendarYear: string;
  /** The tax year of the rules used. */
  rulesYear: ChildcareRulesYear;
  /** True once the calendar has passed the rules held here, so the page can say so. */
  isFallback: boolean;
  rules: ChildcareSupportRules;
}

export function getChildcareSupportRules(now?: Date): ChildcareRulesContext {
  const { calendarYear } = getUkTaxYearContext(now);
  return {
    calendarYear,
    rulesYear: LATEST_CHILDCARE_RULES_YEAR,
    isFallback: calendarYear !== LATEST_CHILDCARE_RULES_YEAR,
    rules: CHILDCARE_SUPPORT_RULES[LATEST_CHILDCARE_RULES_YEAR],
  };
}

export interface ChildcareCostInput {
  nation: ChildcareNation;
  hoursPerWeek: number;
  weeksPerYear: number;
  hourlyRate: number;
  fundedHoursPerYear: number;
  includeTaxFree: boolean;
  /** Use the higher limits, which apply to a child who gets a disability benefit. */
  higherLimit: boolean;
  /** Northern Ireland only, and only with Tax-Free Childcare: the scheme requires it. */
  includeNiSubsidy: boolean;
}

export interface ChildcareCost {
  hoursPerYear: number;
  /** Funded hours taken off: never more than the hours used. */
  fundedHoursUsed: number;
  fullCost: number;
  fundedValue: number;
  niSubsidy: number;
  taxFreeTopUp: number;
  annualCost: number;
  monthlyCost: number;
  /** The support stopped at its limit, so it covers less than its share of the bill. */
  niSubsidyAtLimit: boolean;
  taxFreeAtLimit: boolean;
}

/**
 * One child's childcare over a year, in the order the bill is worked out: the full cost, less funded
 * hours, less the Northern Ireland subsidy (the provider takes it off the bill), less the Tax-Free
 * Childcare top-up on what is left. The cost is taken as the same every month, so a limit set by the
 * month or quarter is tested on a twelfth or a quarter of the year.
 */
export function calculateChildcareCost(
  input: ChildcareCostInput,
  rules: ChildcareSupportRules,
): ChildcareCost {
  const hoursPerYear = input.hoursPerWeek * input.weeksPerYear;
  const fundedHoursUsed = Math.min(input.fundedHoursPerYear, hoursPerYear);
  const fullCost = roundPence(hoursPerYear * input.hourlyRate);
  const fundedValue = roundPence(fundedHoursUsed * input.hourlyRate);
  const bill = fullCost - fundedValue;

  const subsidyApplies =
    input.includeNiSubsidy && input.includeTaxFree && input.nation === "northernIreland";
  const subsidyLimit =
    12 * (input.higherLimit ? rules.niSubsidy.monthlyLimitDisabled : rules.niSubsidy.monthlyLimit);
  const subsidyShare = subsidyApplies ? roundPence(bill * rules.niSubsidy.share) : 0;
  const niSubsidy = Math.min(subsidyShare, subsidyLimit);

  const topUpLimit =
    4 * (input.higherLimit ? rules.taxFree.quarterlyLimitDisabled : rules.taxFree.quarterlyLimit);
  const topUpShare = input.includeTaxFree
    ? roundPence((bill - niSubsidy) * rules.taxFree.topUpShare)
    : 0;
  const taxFreeTopUp = Math.min(topUpShare, topUpLimit);

  const annualCost = roundPence(bill - niSubsidy - taxFreeTopUp);
  return {
    hoursPerYear,
    fundedHoursUsed,
    fullCost,
    fundedValue,
    niSubsidy,
    taxFreeTopUp,
    annualCost,
    monthlyCost: roundPence(annualCost / 12),
    niSubsidyAtLimit: subsidyShare > subsidyLimit,
    taxFreeAtLimit: topUpShare > topUpLimit,
  };
}
