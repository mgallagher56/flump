import { HOME_ESTIMATE_LABEL } from "./picture/selectors/portfolio-totals.js";

/** The accounts set-up saves, each a total under a fixed name. */
export const SET_UP_ACCOUNTS = {
  cash: { name: "Cash and emergency savings", type: "Saving" },
  pension: { name: "Workplace and personal pension", type: "Pension" },
  mortgage: { name: "Residential Mortgage", type: "Mortgage" },
  home: { name: HOME_ESTIMATE_LABEL, type: "Property" },
  debts: { name: "Cards and loans", type: "Credit Card" },
} as const;

/** The budget lines set-up saves, each a total under a fixed name. */
export const SET_UP_BUDGET_LINES = {
  takeHome: { name: "Monthly Take-Home Income", category: "income" },
  rent: { name: "Rent Payment", category: "housing" },
  mortgagePayment: { name: "Mortgage Payment", category: "housing" },
  household: { name: "Household contribution", category: "housing" },
  living: { name: "General living and outgoings", category: "living" },
} as const;
