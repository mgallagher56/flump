/**
 * The public Child Benefit calculator's rules outside the sum itself (`child-benefit.ts`): input
 * limits, starting examples and the rates year. Web's calculator and the phone's screen both read
 * them, so both show the same figures. The words are `@flump/copy/childBenefit`.
 */

import type { ToolRatesBanner } from "./calculator-tools-tax.js";
import type { ToolLimit } from "./calculator-tools.js";
import {
  childBenefitRules,
  estimateChildBenefit,
  MAX_CHILD_BENEFIT_CHILDREN,
} from "./child-benefit.js";
import type { ChildBenefitEstimate, ChildBenefitRules } from "./child-benefit.js";
import type { UkTaxYear } from "./types.js";
import { getUkTaxYearContext } from "./uk-tax-year-calendar.js";

export const CHILD_BENEFIT_TOOL_LIMITS = {
  // £200 is one step of the charge, so each move of the slider past £60,000 changes it by 1%.
  higherIncome: { min: 0, max: 150_000, step: 200 },
} as const satisfies Record<string, ToolLimit>;

/** What the person gives. A blank income is null: the charge is then not known, never £0. */
export interface ChildBenefitToolInput {
  children: number;
  higherIncome: number | null;
}

/** Starting values: examples, never anyone's saved figures. */
export const CHILD_BENEFIT_TOOL_EXAMPLE = {
  children: 2,
  higherIncome: 65_000,
} as const satisfies ChildBenefitToolInput;

export interface ChildBenefitTool {
  year: UkTaxYear;
  banner: ToolRatesBanner;
  rules: ChildBenefitRules;
  estimate: ChildBenefitEstimate;
}

export function childBenefitTool(input: ChildBenefitToolInput, now?: Date): ChildBenefitTool {
  const { calendarYear, ratesYear, isFallback, kind } = getUkTaxYearContext(now);
  return {
    year: ratesYear,
    banner: { show: isFallback || kind === "provisional", isFallback, kind, calendarYear },
    rules: childBenefitRules(ratesYear),
    estimate: estimateChildBenefit({
      children: Math.min(MAX_CHILD_BENEFIT_CHILDREN, Math.max(1, Math.floor(input.children))),
      higherIncome: input.higherIncome === null ? null : Math.max(0, input.higherIncome),
      taxYear: ratesYear,
    }),
  };
}
