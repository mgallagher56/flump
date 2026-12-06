import {
  OVERDRAFT_EXAMPLE,
  OVERDRAFT_LIMITS,
  ZERO_PERCENT_EXAMPLE,
  ZERO_PERCENT_LIMITS,
} from "@flump/finance-engine/calculators";
import {
  INCOME_MULTIPLE_LIMITS,
  LOAN_FROM_PAYMENT_LIMITS,
} from "@flump/finance-engine/mortgage-estimates";
import type { ToolInputsProps } from "./ToolInputs";

const noop = () => {};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const toolInputsStates = {
  /** The overdraft tool's two fields at web's example. */
  overdraft: {
    fields: [
      {
        key: "balance",
        label: "Average amount overdrawn",
        kind: "money",
        limit: OVERDRAFT_LIMITS.balance,
        value: OVERDRAFT_EXAMPLE.balance,
      },
      {
        key: "rate",
        label: "Overdraft interest rate (EAR)",
        hint: "The equivalent annual rate (EAR) shown in your banking app or on your statement.",
        kind: "percent",
        decimals: 1,
        limit: OVERDRAFT_LIMITS.rate,
        value: OVERDRAFT_EXAMPLE.rate,
      },
    ],
    onChange: noop,
  },
  /** Money, a whole number of months and a percentage, the balance left blank. */
  mixed: {
    fields: [
      {
        key: "balance",
        label: "Balance on the 0% card",
        kind: "money",
        limit: ZERO_PERCENT_LIMITS.balance,
        value: null,
      },
      {
        key: "months",
        label: "Months left on the 0% deal",
        kind: "whole",
        limit: ZERO_PERCENT_LIMITS.months,
        value: ZERO_PERCENT_EXAMPLE.months,
      },
      {
        key: "rate",
        label: "Rate after the deal (APR)",
        kind: "percent",
        decimals: 1,
        limit: ZERO_PERCENT_LIMITS.rate,
        value: ZERO_PERCENT_EXAMPLE.rate,
      },
    ],
    onChange: noop,
  },
  /** Plain numbers (S22): a saved 235 month term in years, and an income multiple. */
  numbers: {
    fields: [
      {
        key: "term",
        label: "Term in years",
        kind: "number",
        unit: "years",
        limit: LOAN_FROM_PAYMENT_LIMITS.termYears,
        value: 235 / 12,
      },
      {
        key: "high",
        label: "Upper multiple of yearly income",
        kind: "number",
        limit: { ...INCOME_MULTIPLE_LIMITS, step: 0.01 },
        value: 4.5,
      },
    ],
    onChange: noop,
  },
  /** A term typed past its 40 year end (S22 device check): held at 40, and the line says so. */
  heldAtLimit: {
    fields: [
      {
        key: "term",
        label: "Term in years",
        kind: "number",
        unit: "years",
        limit: LOAN_FROM_PAYMENT_LIMITS.termYears,
        value: LOAN_FROM_PAYMENT_LIMITS.termYears.max,
      },
    ],
    startsHeld: ["term"],
    onChange: noop,
  },
} satisfies Record<string, ToolInputsProps>;
