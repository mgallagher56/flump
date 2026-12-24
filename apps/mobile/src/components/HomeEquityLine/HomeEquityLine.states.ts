import type { HomeEquityLineProps } from "./HomeEquityLine";

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const homeEquityLineStates = {
  withMortgage: { homeValue: 300_000, mortgageBalance: 200_000 },
  ownedOutright: { homeValue: 250_000, mortgageBalance: null },
  owesMore: { homeValue: 180_000, mortgageBalance: 195_000 },
  joint: {
    homeValue: 300_000,
    homeSharePercent: 50,
    mortgageBalance: 200_000,
    mortgageSharePercent: 50,
  },
} satisfies Record<string, HomeEquityLineProps>;
