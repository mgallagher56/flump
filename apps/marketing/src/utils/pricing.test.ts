// @vitest-environment node
import { BUSINESS_DETAILS } from "@flump/business-details";
import { describe, expect, it } from "vite-plus/test";
import {
  FREE_PLAN_LIMITS_PHRASE,
  PLUS_PRICE_OPTIONS,
  plusPriceOptions,
  plusPricesSentence,
} from "./pricing";

describe("Flump Plus prices on the marketing site", () => {
  it("lists the owner's prices from business details: monthly, annual, lifetime", () => {
    expect(PLUS_PRICE_OPTIONS).toEqual([
      { label: "Monthly", price: "£4.99 a month" },
      { label: "Annual", price: "£44.99 a year" },
      // £149 exactly: whole pounds, no ".00".
      { label: "Lifetime", price: "£149 once" },
    ]);
  });

  it("never shows a stand-in price", () => {
    expect(plusPriceOptions({ ...BUSINESS_DETAILS.price, isPlaceholder: true })).toEqual([]);
    expect(plusPricesSentence([])).toBe("");
  });

  it("says the prices as one run of text", () => {
    expect(plusPricesSentence()).toBe("£4.99 a month, £44.99 a year or £149 once");
  });

  it("states the free plan's limits from business details", () => {
    expect(FREE_PLAN_LIMITS_PHRASE).toBe("3 invoices a month and 20 receipts a tax year");
  });
});
