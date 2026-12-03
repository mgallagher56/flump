import type { SectionHeaderProps } from "./SectionHeader";

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const sectionHeaderStates = {
  withTile: {
    title: "Your debts",
    description: "Select edit on a debt to see or change its rate and minimum payment.",
    tile: { name: "trending-down", tone: "apricot" },
  },
  accounts: {
    title: "What you own",
    description: "Money and property you own, from your saved balances.",
    tile: { name: "wallet", tone: "accent" },
  },
  noDescription: { title: "Net worth over time", tile: { name: "scale", tone: "accent" } },
  saidElsewhere: {
    title: "Balance history",
    description: "The whole balance each month, as recorded. Your share is 50% of it.",
    tile: { name: "history", tone: "accent" },
    descriptionSaidElsewhere: true,
  },
  noTile: {
    title: "Not counted in net worth",
    description: "Accounts your net worth choices leave out.",
  },
} satisfies Record<string, SectionHeaderProps>;
