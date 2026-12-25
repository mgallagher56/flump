import { describe, expect, it } from "vite-plus/test";
import { sectionFigure } from "./sectionFigure";

describe("sectionFigure", () => {
  it("says a section's amount to the pound, and marks tax as unverified", () => {
    expect(sectionFigure("savings", { totalSavingsBalance: 1200.4 })).toEqual({
      figure: "£1,200",
      badge: null,
    });
    expect(sectionFigure("tax", { estimatedTaxDue: 840 })).toEqual({
      figure: "£840",
      badge: "unverified",
    });
  });

  it("says nothing where the amount is not known", () => {
    expect(sectionFigure("tax", { estimatedTaxDue: null })).toBeNull();
    expect(sectionFigure("budget", null)).toBeNull();
    expect(sectionFigure("retirement", { total: 5 })).toBeNull();
  });
});
