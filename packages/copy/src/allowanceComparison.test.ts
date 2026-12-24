import type { AllowanceComparison } from "@flump/finance-engine/self-assessment";
import { describe, expect, it } from "vite-plus/test";
import { allowanceComparisonWords } from "./allowanceComparison.js";

const comparison: AllowanceComparison = {
  source: "self-employed",
  taxYear: "2026/27",
  allowance: 1000,
  usableAllowance: 1000,
  grossIncome: 24_000,
  recordedExpenses: 640,
  financeCosts: 0,
  expensesDeduction: 640,
  allowanceDeduction: 1000,
  larger: "allowance",
  withinFullRelief: false,
  financeCostsExcluded: false,
  exclusions: ["partnership"],
  sourceUrl: "https://www.gov.uk/guidance/tax-free-allowances-on-property-and-trading-income",
};

describe("allowanceComparisonWords", () => {
  it("names the trading or the property allowance by source", () => {
    const words = allowanceComparisonWords({ comparison, allowanceUsedInEstimate: 1000 });
    expect(words.title).toBe("Expenses and the trading allowance");
    expect(words.limited).toBe(false);
    expect(words.share).toBeNull();
    expect(
      allowanceComparisonWords({
        comparison: { ...comparison, source: "rental" },
        allowanceUsedInEstimate: 0,
        ownershipSharePct: 50,
      }),
    ).toMatchObject({
      title: "Expenses and the property allowance",
      share: expect.stringContaining("50%"),
    });
  });

  it("marks an allowance the income caps", () => {
    expect(
      allowanceComparisonWords({
        comparison: { ...comparison, usableAllowance: 700, grossIncome: 700 },
        allowanceUsedInEstimate: 700,
      }).limited,
    ).toBe(true);
  });
});
