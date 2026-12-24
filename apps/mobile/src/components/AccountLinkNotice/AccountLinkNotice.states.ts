import type { AccountLinkNoticeProps } from "./AccountLinkNotice";

const base = {
  offer: {
    rowId: "saving",
    rowName: "Monthly saving",
    accountName: "Easy access savings",
    monthly: 150,
    link: "savings",
  },
  onLink: async () => undefined,
  onKeep: () => undefined,
} as const;

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const accountLinkNoticeStates = {
  saving: base,
  debt: {
    ...base,
    offer: {
      rowId: "loan",
      rowName: "Car loan payment",
      accountName: "Car loan",
      monthly: 180,
      link: "debt",
    },
  },
} satisfies Record<string, AccountLinkNoticeProps>;
