// @vitest-environment node
import { SAVED_PLANS_MAX } from "@flump/api-contract";
import { BUSINESS_DETAILS, FREE_PLAN_LIMITS } from "@flump/business-details";
import { describe, expect, it } from "vite-plus/test";
import {
  FREE_PLAN_LIMITS_PHRASE,
  PLUS_PRICE_OPTIONS,
  PLUS_SAVED_PLANS,
  plusPriceOptions,
  plusPricesSentence,
} from "./pricing";

describe("Flump Plus prices on the marketing site", () => {
  it("lists the owner's prices from business details: monthly and annual", () => {
    expect(PLUS_PRICE_OPTIONS).toEqual([
      { label: "Monthly", price: "£4.99 a month" },
      { label: "Annual", price: "£44.99 a year" },
    ]);
  });

  it("never shows a stand-in price", () => {
    expect(plusPriceOptions({ ...BUSINESS_DETAILS.price, isPlaceholder: true })).toEqual([]);
    expect(plusPricesSentence([])).toBe("");
  });

  it("says the prices as one run of text", () => {
    expect(plusPricesSentence()).toBe("£4.99 a month or £44.99 a year");
  });

  it("states the free plan's limits from business details", () => {
    expect(FREE_PLAN_LIMITS_PHRASE).toBe("3 invoices a month and 20 receipts a tax year");
  });

  it("states the saved plans each plan really has", () => {
    expect(PLUS_SAVED_PLANS).toBe(SAVED_PLANS_MAX);
    // The pricing page says "One saved plan" on the free plan.
    expect(FREE_PLAN_LIMITS.savedPlans).toBe(1);
  });
});
