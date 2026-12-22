import type { TaxPot, TaxPotBill } from "@flump/finance-engine/self-assessment";
import type { TaxPotCardProps } from "./TaxPotCard";

/**
 * On 22 December 2026, with £3,000 for 2025/26 and £2,600 for 2026/27: the figures the engine gives
 * for each account below (tax-pot.test.ts works the same ones by hand).
 */
const firstBill: TaxPotBill = {
  taxYear: "2025/26",
  bill: 3000,
  dueDate: "2027-01-31",
  counted: 0,
  remaining: 3000,
  months: 1,
  monthly: 3000,
  paymentsOnAccount: {
    towards: "2026/27",
    amount: 1500,
    january: "2027-01-31",
    july: "2027-07-31",
  },
};
const secondBill: TaxPotBill = {
  taxYear: "2026/27",
  bill: 2600,
  dueDate: "2028-01-31",
  counted: 0,
  remaining: 2600,
  months: 13,
  monthly: 200,
  paymentsOnAccount: {
    towards: "2027/28",
    amount: 1300,
    january: "2028-01-31",
    july: "2028-07-31",
  },
};
const choices = [
  { id: "saver", name: "Savings pot" },
  { id: "current", name: "Everyday account" },
];
const none: TaxPot = {
  bills: [firstBill, secondBill],
  monthly: 3200,
  steps: [
    { monthly: 3200, until: "2027-01-31" },
    { monthly: 200, until: "2028-01-31" },
  ],
  account: null,
  covered: false,
  withoutEstimate: [],
  choices,
};
const firstPaid: TaxPotBill = { ...firstBill, counted: 3000, remaining: 0, monthly: 0 };

const shared = { currentTaxYear: "2026/27", onSave: () => Promise.resolve("saved" as const) };

export const taxPotCardStates = {
  noAccountChosen: { ...shared, pot: none },
  // £3,650 counted: £650 towards the second bill, £1,950 left over 13 months.
  partWay: {
    ...shared,
    pot: {
      ...none,
      bills: [firstPaid, { ...secondBill, counted: 650, remaining: 1950, monthly: 150 }],
      monthly: 150,
      steps: [{ monthly: 150, until: "2028-01-31" }],
      account: { id: "saver", name: "Savings pot", counted: 3650 },
    },
  },
  covered: {
    ...shared,
    pot: {
      ...none,
      bills: [firstPaid, { ...secondBill, counted: 2600, remaining: 0, monthly: 0 }],
      monthly: 0,
      steps: [],
      account: { id: "saver", name: "Savings pot", counted: 6000 },
      covered: true,
    },
  },
  noEstimateYet: {
    ...shared,
    pot: {
      ...none,
      bills: [],
      monthly: null,
      steps: [],
      withoutEstimate: [{ taxYear: "2026/27", notice: null }],
    },
  },
  noChoices: { ...shared, pot: { ...none, choices: [] } },
} satisfies Record<string, TaxPotCardProps>;
