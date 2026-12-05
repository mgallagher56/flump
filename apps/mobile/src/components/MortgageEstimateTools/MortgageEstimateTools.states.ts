import type { MortgageEstimateToolsProps } from "./MortgageEstimateTools";

const noop = () => {};

/** A fixed day inside six months of the rate table, so the stale line does not move with the clock. */
const TODAY = new Date("2026-11-20T12:00:00Z");

/** Where the zone starts for a renter with £1,000 left a month and a £52,000 salary. */
const START = {
  monthlyPaymentGbp: 1000,
  annualRatePct: null,
  termYears: 25,
  depositGbp: null,
  buyingCostsGbp: null,
  primaryAnnualIncomeGbp: 52_000,
  secondAnnualIncomeGbp: null,
  lowMultiple: 4,
  highMultiple: 4.5,
  rateChangeLoanGbp: null,
  rateChangeRatePct: null,
  rateChangeDeltaPct: 1,
} as const;

const base = {
  values: START,
  onChange: noop,
  tool: "from-payment",
  onToolChange: noop,
  rateChange: { loanGbp: null, annualRatePct: null },
  referenceDate: TODAY,
} as const;

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const mortgageEstimateToolsStates = {
  /** £1,000 a month at a typed 5% over 25 years. */
  fromPayment: { ...base, values: { ...START, annualRatePct: 5 } },
  /** No rate typed and no deposit: the prompt to add one. */
  needsRate: base,
  /** No payment: the prompt to enter one. */
  noPayment: { ...base, values: { ...START, monthlyPaymentGbp: null } },
  /** A £40,000 deposit and no rate: the default band, the price and loan to value. */
  withDeposit: { ...base, values: { ...START, depositGbp: 40_000 } },
  /** A rate table more than six months old: the stale line under the rate. */
  staleRates: {
    ...base,
    values: { ...START, depositGbp: 40_000 },
    referenceDate: new Date("2027-09-01T12:00:00Z"),
  },
  /** From income at 4 to 4.5 times £52,000. */
  fromIncome: { ...base, tool: "from-income" },
  /** From income with no income: the prompt. */
  noIncome: { ...base, tool: "from-income", values: { ...START, primaryAnnualIncomeGbp: null } },
  /** If rates change: £200,000 at 4.5% over 25 years, 1 point either way. */
  rateChange: {
    ...base,
    tool: "rate-change",
    rateChange: { loanGbp: 200_000, annualRatePct: 4.5 },
  },
  /** If rates change with no loan or rate yet: the prompt. */
  rateChangeEmpty: { ...base, tool: "rate-change" },
} satisfies Record<string, MortgageEstimateToolsProps>;
