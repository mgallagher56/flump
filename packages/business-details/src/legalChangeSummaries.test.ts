import { describe, expect, it } from "vite-plus/test";
import { legalPage } from "./index.js";
import { legalChangeSummary } from "./legalChangeSummaries.js";

describe("legalChangeSummary", () => {
  it("returns the summary of a version that has one", () => {
    expect(legalChangeSummary("terms", "0.2")).toBe(
      "The AI connection can propose changes, and you are responsible for those you save.",
    );
    expect(legalChangeSummary("terms", "0.3")).toMatch(/^Adds Flump Plus, the paid plan\. /);
    expect(legalChangeSummary("privacy", "0.9")).toMatch(
      /^Adds Flump Plus payments through Stripe/,
    );
  });

  it("returns undefined for a version with no summary, an unknown version or another page", () => {
    expect(legalChangeSummary("terms", "0.1")).toBeUndefined();
    expect(legalChangeSummary("privacy", "0.8")).toBeUndefined();
    expect(legalChangeSummary("terms", "9.9")).toBeUndefined();
    expect(legalChangeSummary("cookies", "0.4")).toBeUndefined();
    // Not a version: an inherited object key must not count as one.
    expect(legalChangeSummary("terms", "toString")).toBeUndefined();
  });

  it("summarises exactly the terms and privacy versions that changed more than wording", () => {
    for (const page of ["terms", "privacy"] as const) {
      const versions = legalPage(page).history.map((v) => v.version);
      const summarised = versions.filter((v) => legalChangeSummary(page, v) !== undefined);
      // terms 0.2 and 0.3; privacy 0.9 (counted by hand from the table).
      expect(summarised).toEqual(page === "terms" ? ["0.3", "0.2"] : ["0.9"]);
    }
  });
});
