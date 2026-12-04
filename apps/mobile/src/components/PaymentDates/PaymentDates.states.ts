import type { PaymentDatesProps } from "./PaymentDates";

/**
 * Named prop sets for the dev gallery and the tests (in place of Storybook stories). The amounts
 * are the engine's for the by-hand cases in `SelfAssessment.test.tsx`.
 */
export const paymentDatesStates = {
  /**
   * £24,000 of trading income and no salary in 2026/27: a £2,712 bill, so payments on account of
   * half each (£1,356). January is the bill plus the first, £4,068; July the second, £1,356.
   */
  withPaymentsOnAccount: {
    payments: {
      january: { date: "2028-01-31", amount: 4068 },
      july: { date: "2028-07-31", amount: 1356 },
      paymentsOnAccountDue: true,
      reason: "due",
    },
  },
  /** A bill under £1,000: one January payment, and July says why there is none. */
  underThreshold: {
    payments: {
      january: { date: "2028-01-31", amount: 640 },
      july: { date: "2028-07-31", amount: null },
      paymentsOnAccountDue: false,
      reason: "bill-under-threshold",
    },
  },
  /** Most of the year's tax taken at source: no July payment, for that reason. */
  takenAtSource: {
    payments: {
      january: { date: "2028-01-31", amount: 1200 },
      july: { date: "2028-07-31", amount: null },
      paymentsOnAccountDue: false,
      reason: "mostly-taken-at-source",
    },
  },
} satisfies Record<string, PaymentDatesProps>;
