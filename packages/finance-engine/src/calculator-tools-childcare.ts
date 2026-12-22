/**
 * The childcare cost tool's rules outside the sum itself (`childcare-support.ts`): input limits,
 * starting examples, the floors on typed values and which support applies. Web's calculator and the
 * phone's screen both read them, so both show the same figures. The words are `@flump/copy/childcare`.
 */

import { floorAtZero } from "./calculator-tools.js";
import type { ToolLimit } from "./calculator-tools.js";
import { calculateChildcareCost, getChildcareSupportRules } from "./childcare-support.js";
import type { ChildcareCost, ChildcareNation, ChildcareRulesContext } from "./childcare-support.js";

export const CHILDCARE_LIMITS = {
  hoursPerWeek: { min: 0, max: 60, step: 0.5 },
  weeksPerYear: { min: 0, max: 52, step: 1 },
  hourlyRate: { min: 0, max: 40, step: 0.1 },
  // 30 hours in each of 52 weeks: above every nation's funded hours.
  fundedHoursPerYear: { min: 0, max: 1560, step: 5 },
} as const satisfies Record<string, ToolLimit>;

/** The funded hours the tool starts from in a nation, and returns to when the nation changes. */
export const childcareFundedStart = (nation: ChildcareNation, now?: Date): number =>
  getChildcareSupportRules(now).rules.fundedHours[nation];

/** What the person types. A blank field is null and counts as 0. */
export interface ChildcareToolInput {
  nation: ChildcareNation;
  hoursPerWeek: number | null;
  weeksPerYear: number | null;
  hourlyRate: number | null;
  fundedHoursPerYear: number | null;
  includeTaxFree: boolean;
  higherLimit: boolean;
  includeNiSubsidy: boolean;
}

/** Starting values: examples, never anyone's saved figures. */
export const CHILDCARE_EXAMPLE = {
  nation: "england",
  hoursPerWeek: 40,
  weeksPerYear: 50,
  hourlyRate: 7,
  fundedHoursPerYear: 1140,
  includeTaxFree: true,
  higherLimit: false,
  includeNiSubsidy: true,
} as const satisfies ChildcareToolInput;

/** What to say under the monthly figure. */
export type ChildcareOutcome = "nothingEntered" | "fullyFunded" | "cost";

export interface ChildcareTool extends ChildcareCost {
  outcome: ChildcareOutcome;
  context: ChildcareRulesContext;
  /** The higher limits and the Northern Ireland subsidy rest on Tax-Free Childcare. */
  showHigherLimit: boolean;
  showNiSubsidy: boolean;
  /** Which steps the working lists: a support left out has no £0 row. */
  showNiSubsidyRow: boolean;
  showTaxFreeRow: boolean;
}

export function childcareTool(input: ChildcareToolInput, now?: Date): ChildcareTool {
  const context = getChildcareSupportRules(now);
  const cost = calculateChildcareCost(
    {
      nation: input.nation,
      hoursPerWeek: floorAtZero(input.hoursPerWeek),
      weeksPerYear: floorAtZero(input.weeksPerYear),
      hourlyRate: floorAtZero(input.hourlyRate),
      fundedHoursPerYear: floorAtZero(input.fundedHoursPerYear),
      includeTaxFree: input.includeTaxFree,
      higherLimit: input.higherLimit,
      includeNiSubsidy: input.includeNiSubsidy,
    },
    context.rules,
  );
  const showNiSubsidy = input.nation === "northernIreland" && input.includeTaxFree;
  return {
    ...cost,
    outcome:
      cost.fullCost === 0
        ? "nothingEntered"
        : cost.fullCost === cost.fundedValue
          ? "fullyFunded"
          : "cost",
    context,
    showHigherLimit: input.includeTaxFree,
    showNiSubsidy,
    showNiSubsidyRow: showNiSubsidy && input.includeNiSubsidy,
    showTaxFreeRow: input.includeTaxFree,
  };
}

/**
 * What "Add to budget" hands over: the cost a month in whole pounds, as the figure shows it, or null
 * when there is no cost to add.
 */
export function childcareBudgetAmount(tool: ChildcareTool): number | null {
  const monthly = Math.round(tool.monthlyCost);
  return monthly > 0 ? monthly : null;
}
