import type { PayBarProps } from "./PayBar";

const BEFORE_TAX = {
  kind: "sum",
  figureLabel: "pay before tax",
  parts: [{ labelKey: "salary", label: "Salary", sign: "+", amount: 3500 }],
  total: 3500,
} as const;

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const payBarStates = {
  /** £3,500 a month: £2,625 kept, £525 Income Tax and £350 into a pension. */
  threeParts: {
    beforeTax: 3500,
    beforeTaxWorking: BEFORE_TAX,
    shares: [
      { part: "takeHome", amount: 2625, share: "75%", start: 0, end: 0.75, working: null },
      { part: "incomeTax", amount: 525, share: "15%", start: 0.75, end: 0.9, working: null },
      { part: "pension", amount: 350, share: "10%", start: 0.9, end: 1, working: null },
    ],
  },
  everyPart: {
    beforeTax: 3500,
    beforeTaxWorking: BEFORE_TAX,
    shares: [
      { part: "takeHome", amount: 2579, share: "74%", start: 0, end: 0.737, working: null },
      { part: "incomeTax", amount: 455, share: "13%", start: 0.737, end: 0.867, working: null },
      {
        part: "nationalInsurance",
        amount: 196,
        share: "6%",
        start: 0.867,
        end: 0.923,
        working: null,
      },
      {
        part: "pension",
        amount: 175,
        share: "5%",
        start: 0.923,
        end: 0.973,
        working: {
          kind: "sum",
          figureLabel: "pension",
          parts: [
            { labelKey: "pension", label: "Your 5% pension a month", sign: "+", amount: 175 },
          ],
          total: 175,
        },
      },
      { part: "studentLoan", amount: 95, share: "3%", start: 0.973, end: 1, working: null },
    ],
  },
} satisfies Record<string, PayBarProps>;
