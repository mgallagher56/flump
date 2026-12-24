import type { ChildBenefitProps } from "./ChildBenefit";

const saved = () => Promise.resolve("saved" as const);

export const childBenefitStates = {
  nothingSaved: {
    savedChildren: 0,
    startingIncome: 70_000,
    householdHigherIncome: null,
    taxYear: "2026/27",
    showNotice: true,
    onSave: saved,
  },
  // Half of it is charged at £70,000.
  withCharge: {
    savedChildren: 2,
    startingIncome: 70_000,
    householdHigherIncome: null,
    taxYear: "2026/27",
    showNotice: true,
    onSave: saved,
  },
  noCharge: {
    savedChildren: 1,
    startingIncome: 38_000,
    householdHigherIncome: "you",
    taxYear: "2026/27",
    showNotice: true,
    onSave: saved,
  },
  otherMemberHigher: {
    savedChildren: 1,
    startingIncome: 70_000,
    householdHigherIncome: "other",
    taxYear: "2026/27",
    showNotice: true,
    onSave: saved,
  },
  offline: {
    savedChildren: 1,
    startingIncome: 70_000,
    householdHigherIncome: null,
    taxYear: "2026/27",
    showNotice: true,
    offline: true,
    onSave: saved,
  },
} satisfies Record<string, ChildBenefitProps>;
