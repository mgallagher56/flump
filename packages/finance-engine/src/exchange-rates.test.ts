import { describe, expect, it } from "vite-plus/test";
import { crossRate } from "./exchange-rates.js";

describe("crossRate", () => {
  const rates = { EUR: 1, GBP: 0.8623, USD: 1.089, JPY: 170.25, IDR: 17_350 };

  it("is how much of the other currency one unit of the group's buys", () => {
    // 1 / 0.8623 and 1.089 / 0.8623, by hand, to six places.
    expect(crossRate(rates, "GBP", "EUR")).toBe(1.159689);
    expect(crossRate(rates, "GBP", "USD")).toBe(1.262902);
    expect(crossRate(rates, "EUR", "GBP")).toBe(0.8623);
    // 0.8623 / 170.25.
    expect(crossRate(rates, "JPY", "GBP")).toBe(0.005065);
  });

  it("has none for a currency without a rate", () => {
    expect(crossRate(rates, "GBP", "CHF")).toBeNull();
    expect(crossRate(rates, "CHF", "GBP")).toBeNull();
    expect(crossRate({ GBP: 0 }, "GBP", "GBP")).toBeNull();
    expect(crossRate({ GBP: 0, EUR: 1 }, "GBP", "EUR")).toBeNull();
  });

  it("has none when six decimal places are too few to convert by", () => {
    expect(crossRate(rates, "IDR", "GBP")).toBeNull();
    expect(crossRate({ A: 1000, B: 1 }, "A", "B")).toBe(0.001);
    expect(crossRate({ A: 1001, B: 1 }, "A", "B")).toBeNull();
  });
});
