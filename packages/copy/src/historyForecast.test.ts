import { describe, expect, it } from "vite-plus/test";
import { differenceLabel, differenceSentence, forecastSummary } from "./historyForecast.js";

describe("net worth history's recorded against estimate words", () => {
  it("the difference sentence, either way and at zero", () => {
    expect(differenceSentence("£120", 120, "March 2026")).toBe(
      "Your recorded net worth was £120 above the estimate in March 2026.",
    );
    expect(differenceSentence("£120", -120, "March 2026")).toBe(
      "Your recorded net worth was £120 below the estimate in March 2026.",
    );
    expect([120, -120, 0].map(differenceLabel)).toEqual([
      "Above the estimate",
      "Below the estimate",
      "Same as the estimate",
    ]);
    expect(differenceSentence("£0", 0, "March 2026")).toBe(
      "Your recorded net worth was the same as the estimate in March 2026.",
    );
  });

  it("the chart summary's two figures", () => {
    expect(forecastSummary("March 2026", "£1,850", "£1,800")).toBe(
      "In March 2026 your recorded net worth was £1,850 and the estimate was £1,800.",
    );
  });
});
