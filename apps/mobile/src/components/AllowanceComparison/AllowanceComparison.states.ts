import type { AllowanceComparisonProps } from "./AllowanceComparison";

const noop = () => {};

const trading: AllowanceComparisonProps["comparison"] = {
  source: "self-employed",
  taxYear: "2026/27",
  allowance: 1000,
  usableAllowance: 1000,
  grossIncome: 24_000,
  recordedExpenses: 640,
  financeCosts: 0,
  expensesDeduction: 640,
  allowanceDeduction: 1000,
  larger: "allowance",
  withinFullRelief: false,
  financeCostsExcluded: false,
  exclusions: ["partnership", "employer-or-connected"],
  sourceUrl: "https://www.gov.uk/guidance/tax-free-allowances-on-property-and-trading-income",
};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const allowanceComparisonStates = {
  tradingAllowanceUsed: {
    comparison: trading,
    allowanceUsedInEstimate: 1000,
    onOpenSource: noop,
  },
  incomeUnderTheAllowance: {
    comparison: {
      ...trading,
      usableAllowance: 700,
      grossIncome: 700,
      allowanceDeduction: 700,
      withinFullRelief: true,
    },
    allowanceUsedInEstimate: 700,
    onOpenSource: noop,
  },
  sharedRental: {
    comparison: {
      ...trading,
      source: "rental",
      recordedExpenses: 2400,
      expensesDeduction: 2400,
      financeCosts: 5400,
      larger: "expenses",
      financeCostsExcluded: true,
      exclusions: ["rent-a-room", "finance-cost-relief"],
    },
    allowanceUsedInEstimate: 0,
    ownershipSharePct: 50,
    onOpenSource: noop,
  },
  noEstimate: {
    comparison: trading,
    allowanceUsedInEstimate: null,
    unknownEstimate: null,
    onOpenSource: noop,
  },
} satisfies Record<string, AllowanceComparisonProps>;
