import type { FigureWorking, PayShare } from "@flump/finance-engine";

/** £3,500 a month: £2,625 kept, £525 Income Tax and £350 into a pension. */
export const SHARES: Array<PayShare> = [
  { part: "takeHome", amount: 2625, share: "75%", start: 0, end: 0.75, working: null },
  { part: "incomeTax", amount: 525, share: "15%", start: 0.75, end: 0.9, working: null },
  { part: "pension", amount: 350, share: "10%", start: 0.9, end: 1, working: null },
];

export const BEFORE_TAX: FigureWorking = {
  kind: "sum",
  figureLabel: "pay before tax",
  parts: [{ labelKey: "salary", label: "Salary", sign: "+", amount: 3500 }],
  total: 3500,
};
