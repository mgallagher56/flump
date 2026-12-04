// @vitest-environment node
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import { TAX_SIGNOFF_TABLE } from "./tax-signoff-table.generated.js";
import { getTaxFeatureVerification, getTaxYearVerification } from "./tax-year-verification.js";
import {
  buildTaxSignoffTable,
  taxFeatureVerificationFromVectors,
  taxYearVerificationFromVectors,
  UK_TAX_SIGNOFF_CATALOGUES,
} from "./test-vectors/verification-from-vectors.js";
import { SUPPORTED_UK_TAX_YEARS } from "./types.js";
import type { UkTaxFeature } from "./types.js";

// Drift guards for the generated sign-off table (Fable decider, 4 Dec 2026, option A): the table
// app code reads must say what the vector catalogues say, and the runtime functions that read it
// must answer exactly as the catalogue-reading functions they replaced.

const FEATURES: ReadonlyArray<UkTaxFeature> = ["core", "hicbc", "whatIf", "scheduled"];

/** The default provisional list (undefined), none, and the year itself. */
const provisionalLists = (y: string) => [undefined, [], [y]];

/** Every module a file reaches through value imports and re-exports (type-only ones are erased). */
function reach(file: string, seen = new Set<string>()): Set<string> {
  if (seen.has(file)) {
    return seen;
  }
  seen.add(file);
  const source = readFileSync(file, "utf8");
  for (const m of source.matchAll(/^(?:import|export)\s+(?!type\b)[^;]*?from\s+"(\.[^"]+)"/gms)) {
    reach(resolve(dirname(file), (m[1] ?? "").replace(/\.js$/, ".ts")), seen);
  }
  return seen;
}

describe("the generated tax sign-off table", () => {
  it("is what the vector catalogues give (run: bun scripts/generate-tax-signoff-table.ts)", () => {
    expect(buildTaxSignoffTable(UK_TAX_SIGNOFF_CATALOGUES)).toEqual(TAX_SIGNOFF_TABLE);
  });

  it("has a row for every supported year", () => {
    for (const y of SUPPORTED_UK_TAX_YEARS) {
      expect(Object.keys(TAX_SIGNOFF_TABLE), y).toContain(y);
    }
  });
});

describe("the runtime functions answer as the catalogue-reading ones", () => {
  const years = [...Object.keys(TAX_SIGNOFF_TABLE), "1999/00"];

  it("getTaxYearVerification, status and detail, for every year and provisional list", () => {
    for (const y of years) {
      for (const p of provisionalLists(y)) {
        expect(getTaxYearVerification(y, p), `${y} ${JSON.stringify(p)}`).toEqual(
          taxYearVerificationFromVectors(y, p),
        );
      }
    }
  });

  it("getTaxFeatureVerification, for every year, feature and provisional list", () => {
    for (const y of years) {
      for (const f of FEATURES) {
        for (const p of provisionalLists(y)) {
          expect(
            getTaxFeatureVerification(y, f, undefined, p),
            `${y} ${f} ${JSON.stringify(p)}`,
          ).toBe(taxFeatureVerificationFromVectors(y, f, undefined, p));
        }
      }
    }
  });

  it("a year with no row is unverified", () => {
    expect(getTaxFeatureVerification("2026/27", "core", {}, [])).toBe("unverified");
    expect(getTaxYearVerification("2026/27", [], {}).status).toBe("unverified");
    expect(getTaxFeatureVerification("constructor", "core", undefined, [])).toBe("unverified");
  });

  it("the provisional 'checked' sentence reads everyVector, not the core and Self Assessment flag", () => {
    // Fixture row: core and Self Assessment signed, a what-if vector not, so every vector is not.
    const features = { core: true, hicbc: false, whatIf: true, scheduled: false };
    const table = { "2030/31": { features, coreAndSelfAssessment: true, everyVector: false } };
    expect(getTaxYearVerification("2030/31", ["2030/31"], table)).toEqual({
      status: "unverified",
      detail:
        "2030/31 figures use rates that are announced but not yet law. Treat them as an estimate and check them against HMRC.",
    });
    expect(getTaxYearVerification("2030/31", [], table).status).toBe("verified");
    expect(getTaxFeatureVerification("2030/31", "hicbc", table, [])).toBe("unverified");
    expect(getTaxFeatureVerification("2030/31", "whatIf", table, [])).toBe("verified");
  });
});

describe("literal pins", () => {
  it("2026/27 scheduled is verified and 2025/26 scheduled is not", () => {
    // Only 2026/27 has scheduled vectors (the 2029 cap illustrations), all signed on 24 Nov 2026.
    expect(getTaxFeatureVerification("2026/27", "scheduled")).toBe("verified");
    expect(getTaxFeatureVerification("2025/26", "scheduled")).toBe("unverified");
  });

  it("2027/28 says its figures use announced rates that were checked", () => {
    expect(getTaxYearVerification("2027/28")).toEqual({
      status: "unverified",
      detail:
        "2027/28 figures use rates that are announced but not yet law. They have been checked against the announced rates. Treat them as an estimate.",
    });
  });
});

describe("what app code reaches", () => {
  it("the engine root, uk-take-home.ts and tax-year-verification.ts reach no test-vectors file", () => {
    for (const file of ["index.ts", "uk-take-home.ts", "tax-year-verification.ts"]) {
      const files = [...reach(resolve(__dirname, file))];
      expect(
        files.some((f) => f.endsWith("/tax-signoff-table.generated.ts")),
        file,
      ).toBe(true);
      expect(
        files.filter((f) => f.includes("test-vectors")),
        file,
      ).toEqual([]);
    }
  });
});
