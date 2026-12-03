import type { MortgageDetailsProps } from "./MortgageDetails";

const noop = () => {};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const mortgageDetailsStates = {
  /** The home owner (personas.ts HOMEOWNER): home £310,000, mortgage £186,000, 218 months left. */
  owner: {
    isBtl: false,
    mortgageType: "repayment",
    remainingTerm: 218 / 12,
    accountName: "Residential mortgage",
    savedLine: "Saved. Last updated November 2026",
    homeEquity: {
      homeValue: 310_000,
      homeSharePercent: null,
      mortgageBalance: 186_000,
      mortgageSharePercent: null,
    },
    onEdit: noop,
  },
  /** Held jointly at 50%: equity at the person's share. */
  joint: {
    isBtl: false,
    mortgageType: "repayment",
    remainingTerm: 20,
    accountName: "Residential mortgage",
    savedLine: "Saved",
    homeEquity: {
      homeValue: 310_000,
      homeSharePercent: 50,
      mortgageBalance: 186_000,
      mortgageSharePercent: 50,
    },
    onEdit: noop,
  },
  btl: {
    isBtl: true,
    mortgageType: "interest-only",
    remainingTerm: 0,
    accountName: "Flat mortgage",
    savedLine: "Saved",
    homeEquity: null,
    onEdit: noop,
  },
  /** Offline: no Edit. */
  offline: {
    isBtl: false,
    mortgageType: "repayment",
    remainingTerm: 20,
    accountName: null,
    savedLine: "Saved",
    homeEquity: null,
  },
} satisfies Record<string, MortgageDetailsProps>;
