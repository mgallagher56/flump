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
  payments: null,
  estimateYears: ["2025/26", "2026/27"],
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

const shared = {
  currentTaxYear: "2026/27",
  onSave: () => Promise.resolve("saved" as const),
  onSaveCovers: () => Promise.resolve("saved" as const),
};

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
  // On 24 December 2026: £3,492 for 2026/27 alone, £892 counted, half the bill twice on top.
  withPayments: {
    ...shared,
    pot: {
      ...none,
      bills: [],
      estimateYears: ["2026/27"],
      payments: {
        list: [
          {
            dueDate: "2028-01-31",
            amount: 5238,
            bill: { taxYear: "2026/27", amount: 3492, takenOff: 0 },
            onAccount: { towards: "2027/28", amount: 1746, part: "first" },
            counted: 892,
            remaining: 4346,
            months: 13,
            monthly: 335,
          },
          {
            dueDate: "2028-07-31",
            amount: 1746,
            bill: null,
            onAccount: { towards: "2027/28", amount: 1746, part: "second" },
            counted: 0,
            remaining: 1746,
            months: 19,
            monthly: 92,
          },
        ],
        nothingTakenOff: ["2026/27"],
        notExpected: [],
        over: [],
        ahead: ["2027/28"],
        threshold: 1000,
      },
      monthly: 427,
      steps: [
        { monthly: 427, until: "2028-01-31" },
        { monthly: 92, until: "2028-07-31" },
      ],
      account: { id: "saver", name: "Savings pot", counted: 892 },
    },
  },
  noEstimateYet: {
    ...shared,
    pot: {
      ...none,
      bills: [],
      estimateYears: [],
      monthly: null,
      steps: [],
      withoutEstimate: [{ taxYear: "2026/27", notice: null }],
    },
  },
  noChoices: { ...shared, pot: { ...none, choices: [] } },
} satisfies Record<string, TaxPotCardProps>;
