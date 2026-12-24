import type { SectionHeaderProps } from "./SectionHeader";

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const sectionHeaderStates = {
  withTile: {
    title: "Your debts",
    description: "The balance you owe on each, highest first.",
    tile: { name: "trending-down", tone: "apricot" },
  },
  accounts: {
    title: "What you own",
    description: "Your saved balances for the money and property you own.",
    tile: { name: "wallet", tone: "accent" },
  },
  noDescription: { title: "Net worth over time", tile: { name: "scale", tone: "accent" } },
  saidElsewhere: {
    title: "Balance history",
    description: "This is the whole balance for each month. Your share is 50% of it.",
    tile: { name: "history", tone: "accent" },
    descriptionSaidElsewhere: true,
  },
  noTile: {
    title: "Not counted in net worth",
    description: "Accounts your net worth choices leave out.",
  },
} satisfies Record<string, SectionHeaderProps>;
