import type { MortgageEquityBarProps } from "./MortgageEquityBar";

const OWNER = { home: 310_000, owed: 186_000, equity: 124_000, owedFraction: 0.6 };

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const mortgageEquityBarStates = {
  owner: { parts: OWNER, isProperty: false, isShare: false, shareNote: null },
  joint: {
    parts: { home: 155_000, owed: 93_000, equity: 62_000, owedFraction: 0.6 },
    isProperty: false,
    isShare: true,
    shareNote: "At your 50% share. The balance on the rest of this page is the whole mortgage.",
  },
  /** Everything it is worth is owed. */
  noEquity: {
    parts: { home: 200_000, owed: 200_000, equity: 0, owedFraction: 1 },
    isProperty: true,
    isShare: false,
    shareNote: null,
  },
} satisfies Record<string, MortgageEquityBarProps>;
