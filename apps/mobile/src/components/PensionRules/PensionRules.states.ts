import type { PensionRulesProps } from "./PensionRules";

/**
 * Named prop sets for the dev gallery and the tests (in place of Storybook stories). The lines are
 * what the engine's `pensionRulesLines` gives for 2026/27; the screen always passes the engine's.
 */
export const pensionRulesStates = {
  /** The home owner: £58,000 at 8% and 5%, net pay. */
  owner: {
    lines: [
      "At your saved figures, £7,540 a year is paid in.",
      "The standard annual allowance is £60,000 a year.",
      "The tax-free lump sum allowance is £268,275.",
      "The full new State Pension is £12,547.60 a year.",
      "The auto-enrolment minimum is 8% of the pay that counts for your pension. At least 3% of that comes from your employer.",
      "Your details say this is not paid by salary sacrifice.",
    ],
  },
  /** Nothing answered: no paid-in line, the method not set. */
  unanswered: {
    lines: [
      "The standard annual allowance is £60,000 a year.",
      "The tax-free lump sum allowance is £268,275.",
      "The full new State Pension is £12,547.60 a year.",
      "The auto-enrolment minimum is 8% of the pay that counts for your pension. At least 3% of that comes from your employer.",
      "Contribution method: not set in your details.",
    ],
  },
} satisfies Record<string, PensionRulesProps>;
