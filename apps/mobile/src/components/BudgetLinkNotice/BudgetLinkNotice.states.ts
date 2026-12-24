import type { BudgetLinkNoticeProps } from "./BudgetLinkNotice";

const takeHome = {
  link: "take_home",
  monthly: 2085,
  kind: null,
  paymentEstimated: false,
  rowIds: ["salary"],
} as const;
const mortgage = {
  link: "housing",
  monthly: 940,
  kind: "mortgage",
  paymentEstimated: true,
  rowIds: ["repairs"],
} as const;
const base = {
  offers: [{ ...takeHome, rowIds: [...takeHome.rowIds] }],
  onAdd: async () => undefined,
  onChooseEntry: () => undefined,
};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const budgetLinkNoticeStates = {
  takeHome: base,
  both: { ...base, offers: [...base.offers, { ...mortgage, rowIds: [...mortgage.rowIds] }] },
  choosing: { ...base, onChooseEntry: undefined },
  nothingToReplace: { ...base, offers: [{ ...takeHome, rowIds: [] }] },
  none: { ...base, offers: [] },
} satisfies Record<string, BudgetLinkNoticeProps>;
