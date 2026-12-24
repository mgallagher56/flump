// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { HERO_FIGURES } from "../components/HomeHero/heroData";
import { payRiseResult } from "../components/PayRiseTeaser/payRise";
import { EXAMPLE_PAY_RISE, EXAMPLE_TAKE_HOME } from "./phoneExample";
import { formatGbp } from "./pounds";

describe("the mobile app page's examples", () => {
  it("shows the home page's own take-home pay", () => {
    expect(EXAMPLE_TAKE_HOME.monthly).toBe(2277);
    expect(formatGbp(EXAMPLE_TAKE_HOME.monthly)).toBe(HERO_FIGURES.netMonthly);
  });

  it("shows what the pay rise tool keeps a month", () => {
    const { salary, rise, keptMonthly } = EXAMPLE_PAY_RISE;
    expect(keptMonthly).toBe(120);
    expect(payRiseResult(salary, rise).keptMonthly).toBeCloseTo(keptMonthly, 2);
  });
});
