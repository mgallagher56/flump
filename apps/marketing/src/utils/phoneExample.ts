/**
 * The example figures on the mobile app page's two columns. Written out here so the page does not
 * carry the finance engine for a fixed example; `phoneExample.test.ts` holds each to what the app
 * works out.
 */
export const EXAMPLE_TAKE_HOME = { monthly: 2277 } as const;

/** £2,000 more a year on £39,000, and what reaches the monthly pay. */
export const EXAMPLE_PAY_RISE = { salary: 39_000, rise: 2000, keptMonthly: 120 } as const;

export const EXAMPLE_CHECK_IN = { done: 3, accounts: 5 } as const;

export const EXAMPLE_REMINDER = { date: "31 March", what: "Fixed rate ends" } as const;
