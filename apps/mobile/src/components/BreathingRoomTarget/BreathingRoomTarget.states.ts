import type { BreathingRoomTargetProps } from "./BreathingRoomTarget";

const saved = () => Promise.resolve("saved" as const);

/** The renter persona: £8,200 to draw on over £1,615 of essentials a month. */
const basis = {
  liquidCash: 8200,
  monthlyFromSavings: 1615,
  keptIncome: 0,
  coveredByIncome: false,
};

export const breathingRoomTargetStates = {
  none: { months: null, basis, onSave: saved },
  // 6 months at £1,615 is £9,690.
  set: { months: 6, basis, onSave: saved },
  // 3 months at £1,615 is £4,845, less than the £8,200.
  covered: { months: 3, basis, onSave: saved },
  // £1,000 a month kept leaves £615 a month to draw: 18 months is £11,070.
  incomeKept: {
    months: 18,
    basis: { ...basis, monthlyFromSavings: 615, keptIncome: 1000 },
    onSave: saved,
  },
  coveredByIncome: {
    months: 6,
    basis: { ...basis, monthlyFromSavings: 0, keptIncome: 2000, coveredByIncome: true },
    onSave: saved,
  },
  noFigure: { months: 6, basis: null, onSave: saved },
  notSent: { months: 6, basis, notSent: "Not sent yet", onSave: saved },
  offline: { months: 6, basis, offline: true, onSave: saved },
} satisfies Record<string, BreathingRoomTargetProps>;
