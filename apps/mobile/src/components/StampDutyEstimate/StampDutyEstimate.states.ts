import { solvePropertyPrice } from "@flump/finance-engine/mortgage-estimates";
import type { StampDutyEstimateProps } from "./StampDutyEstimate";

const noop = () => {};

const base = {
  propertyPriceGbp: null,
  jurisdiction: null,
  allFirstTimeBuyersMainHome: null,
  fromEstimate: null,
  onPropertyPriceChange: noop,
  onJurisdictionChange: noop,
  onAllFirstTimeBuyersMainHomeChange: noop,
  initiallyOpen: true,
} as const;

/** A £250,000 loan and a £50,000 deposit in England, not first-time buyers: one solved price. */
const solved = solvePropertyPrice({
  loanGbp: 250_000,
  depositGbp: 50_000,
  jurisdiction: "ENGLAND_NI",
  isFirstTimeBuyer: false,
});
/** The same loan with a £1,000 deposit: short of the tax at a price equal to the loan. */
const short = solvePropertyPrice({
  loanGbp: 250_000,
  depositGbp: 1000,
  jurisdiction: "ENGLAND_NI",
  isFirstTimeBuyer: false,
});

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const stampDutyEstimateStates = {
  /** As the screen first shows it: closed. */
  closed: { ...base, initiallyOpen: false },
  /** Open with nothing typed: the price field, the place unchosen and the price prompt. */
  empty: base,
  /** £300,000 typed, the place not yet chosen. */
  noPlace: { ...base, propertyPriceGbp: 300_000 },
  /** £300,000 in England, the first-time buyer question not yet answered. */
  askFirstTimeBuyer: { ...base, propertyPriceGbp: 300_000, jurisdiction: "ENGLAND_NI" },
  /** £300,000 in England, not first-time buyers. */
  england: {
    ...base,
    propertyPriceGbp: 300_000,
    jurisdiction: "ENGLAND_NI",
    allFirstTimeBuyersMainHome: false,
  },
  /** £300,000 in Scotland, first-time buyers. */
  scotland: {
    ...base,
    propertyPriceGbp: 300_000,
    jurisdiction: "SCOTLAND",
    allFirstTimeBuyersMainHome: true,
  },
  /** £300,000 in Wales: no first-time buyer relief, so no question. */
  wales: { ...base, propertyPriceGbp: 300_000, jurisdiction: "WALES" },
  /** The loan tool's price, solved, in England. */
  fromEstimate: {
    ...base,
    jurisdiction: "ENGLAND_NI",
    allFirstTimeBuyersMainHome: false,
    fromEstimate: { low: solved, high: solved },
  },
  /** The loan tool's price with a deposit short of the tax. */
  depositShort: {
    ...base,
    jurisdiction: "ENGLAND_NI",
    allFirstTimeBuyersMainHome: false,
    fromEstimate: { low: short, high: short },
  },
  /** Every answer in, but no default rate fits once the tax comes off: no figure. */
  noRate: {
    ...base,
    jurisdiction: "ENGLAND_NI",
    allFirstTimeBuyersMainHome: false,
    fromEstimate: { low: null, high: null },
  },
} satisfies Record<string, StampDutyEstimateProps>;
