// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import {
  asksFirstTimeBuyerQuestion,
  estimateStampDuty,
  stampDutyFromEstimateFigures,
  stampDutyTaxAnswers,
} from "./mortgage-estimates-page.js";
import { solvePropertyPrice } from "./property-price-solver.js";

/*
 * Moved word for word from web's StampDutyEstimate.test.tsx with the functions they test (E12 S22
 * PR A): no expected value is edited.
 */

/** SDLT England, not first-time: £225,000 loan, £27,500 deposit -> price £250,000, tax £2,500. */
const solvedAt250k = solvePropertyPrice({
  loanGbp: 225_000,
  depositGbp: 27_500,
  jurisdiction: "ENGLAND_NI",
});
/** SDLT England: £200,000 loan, £27,500 deposit -> price £225,491, tax £2,009 (floored). */
const solvedAt225k = solvePropertyPrice({
  loanGbp: 200_000,
  depositGbp: 27_500,
  jurisdiction: "ENGLAND_NI",
});
/** SDLT England: £300,000 loan, £4,000 deposit; tax at £300,000 = £5,000, so short by £1,000. */
const shortAt300k = solvePropertyPrice({
  loanGbp: 300_000,
  depositGbp: 4000,
  jurisdiction: "ENGLAND_NI",
});

describe("estimateStampDuty", () => {
  it("returns null until price, place and (where asked) the first-time buyer answer are given", () => {
    expect(
      estimateStampDuty({
        propertyPriceGbp: null,
        jurisdiction: "ENGLAND_NI",
        allFirstTimeBuyersMainHome: false,
      }),
    ).toBeNull();
    expect(
      estimateStampDuty({
        propertyPriceGbp: 0,
        jurisdiction: "ENGLAND_NI",
        allFirstTimeBuyersMainHome: false,
      }),
    ).toBeNull();
    expect(
      estimateStampDuty({
        propertyPriceGbp: 250_000,
        jurisdiction: null,
        allFirstTimeBuyersMainHome: false,
      }),
    ).toBeNull();
    expect(
      estimateStampDuty({
        propertyPriceGbp: 250_000,
        jurisdiction: "SCOTLAND",
        allFirstTimeBuyersMainHome: null,
      }),
    ).toBeNull();
  });

  it("does not need the first-time buyer answer in Wales, which has no relief", () => {
    // LTT £300,000: 0% on the first £225,000; 6% x (300,000 - 225,000) = 6% x 75,000 = £4,500.
    const res = estimateStampDuty({
      propertyPriceGbp: 300_000,
      jurisdiction: "WALES",
      allFirstTimeBuyersMainHome: null,
    });
    expect(res?.taxGbp).toBe(4500);
    expect(asksFirstTimeBuyerQuestion("WALES")).toBe(false);
    expect(asksFirstTimeBuyerQuestion("ENGLAND_NI")).toBe(true);
    expect(asksFirstTimeBuyerQuestion("SCOTLAND")).toBe(true);
    expect(asksFirstTimeBuyerQuestion(null)).toBe(false);
  });

  it("passes the first-time buyer answer through: yes gives relief, no does not", () => {
    // SDLT £400,000, first-time buyer: 0% to £300,000; 5% x 100,000 = £5,000.
    // SDLT £400,000, standard: 2% x 125,000 = £2,500; 5% x 150,000 = £7,500; total £10,000.
    expect(
      estimateStampDuty({
        propertyPriceGbp: 400_000,
        jurisdiction: "ENGLAND_NI",
        allFirstTimeBuyersMainHome: true,
      })?.taxGbp,
    ).toBe(5000);
    expect(
      estimateStampDuty({
        propertyPriceGbp: 400_000,
        jurisdiction: "ENGLAND_NI",
        allFirstTimeBuyersMainHome: false,
      })?.taxGbp,
    ).toBe(10_000);
  });
});

describe("stampDutyTaxAnswers", () => {
  it("returns the answers once the place and, where asked, the first-time buyer answer are in", () => {
    expect(
      stampDutyTaxAnswers({ jurisdiction: null, allFirstTimeBuyersMainHome: true }),
    ).toBeNull();
    expect(
      stampDutyTaxAnswers({ jurisdiction: "SCOTLAND", allFirstTimeBuyersMainHome: null }),
    ).toBeNull();
    expect(
      stampDutyTaxAnswers({ jurisdiction: "SCOTLAND", allFirstTimeBuyersMainHome: true }),
    ).toEqual({ jurisdiction: "SCOTLAND", isFirstTimeBuyer: true });
    expect(
      stampDutyTaxAnswers({ jurisdiction: "ENGLAND_NI", allFirstTimeBuyersMainHome: false }),
    ).toEqual({ jurisdiction: "ENGLAND_NI", isFirstTimeBuyer: false });
    // Wales has no relief: the question is not asked, so a stale yes is not passed on.
    expect(
      stampDutyTaxAnswers({ jurisdiction: "WALES", allFirstTimeBuyersMainHome: true }),
    ).toEqual({ jurisdiction: "WALES", isFirstTimeBuyer: false });
  });
});

describe("stampDutyFromEstimateFigures", () => {
  it("is null until both ends have a result, and flags a short deposit at the high end", () => {
    expect(stampDutyFromEstimateFigures({ low: null, high: null })).toBeNull();
    expect(stampDutyFromEstimateFigures({ low: solvedAt225k, high: null })).toBeNull();
    const range = stampDutyFromEstimateFigures({ low: solvedAt225k, high: solvedAt250k });
    expect(range?.low.taxGbp).toBe(2009);
    expect(range?.high.taxGbp).toBe(2500);
    expect(range?.highIsShort).toBe(false);
    const short = stampDutyFromEstimateFigures({ low: solvedAt250k, high: shortAt300k });
    // The short end shows the tax at a price equal to the loan: 2,500 + 5% x 50,000 = £5,000.
    expect(short?.high.taxGbp).toBe(5000);
    expect(short?.highIsShort).toBe(true);
    expect(short?.lowIsShort).toBe(false);
    expect(range?.lowIsShort).toBe(false);
    expect(
      stampDutyFromEstimateFigures({
        low: solvedAt250k,
        high: { status: "invalid-input", field: "loanGbp" },
      }),
    ).toBeNull();
  });
});
