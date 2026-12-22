import { describe, expect, it } from "vite-plus/test";
import * as words from "./calculators.js";
import { CALCULATORS, PAY_RISE_FROM_PAY } from "./calculators.js";

describe("Calculators words only the phone shows", () => {
  it("the website link to each tool's guide (ruling 3)", () => {
    expect(CALCULATORS.guideOnWebsite).toBe("Guide and common questions on the website");
  });

  it("the line over the pay rise tool when opened from Pay (ruling 6)", () => {
    expect(PAY_RISE_FROM_PAY).toBe(
      "This starts from your saved pay details. They stay as they are, whatever you change here.",
    );
  });

  it("has no line sending people to the website for a pay rise chart: neither app has one", () => {
    expect(words).not.toHaveProperty("PAY_RISE_CHART_ON_WEBSITE");
  });
});
