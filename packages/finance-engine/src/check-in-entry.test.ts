// @vitest-environment node
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import * as entry from "./check-in-entry.js";

/** Every module a file reaches through value imports and re-exports (type-only ones are erased). */
function reach(file: string, seen = new Set<string>()): Set<string> {
  if (seen.has(file)) {
    return seen;
  }
  seen.add(file);
  const source = readFileSync(file, "utf8");
  for (const m of source.matchAll(/^(?:import|export)\s+(?!type\b)[^;]*?from\s+"(\.[^"]+)"/gms)) {
    reach(resolve(dirname(file), (m[1] as string).replace(/\.js$/, ".ts")), seen);
  }
  return seen;
}

describe("the check-in entry", () => {
  it("reaches no test vector module, so the app bundle carries none", () => {
    const files = [...reach(resolve(__dirname, "check-in-entry.ts"))];
    expect(files.some((f) => f.endsWith("check-in.ts"))).toBe(true);
    expect(files.filter((f) => f.includes("test-vectors"))).toEqual([]);
    expect(files.some((f) => f.endsWith("tax-year-verification.ts"))).toBe(false);
  });

  it("exports what the mobile check-in uses", () => {
    for (const name of [
      "buildCheckInSteps",
      "checkInPayload",
      "selectCheckInPartDone",
      "buildCheckInSummary",
      "calculateCheckInBalance",
      "isCheckInDue",
      "netWorthBasisFromProfile",
      "countsTowardNetWorth",
      "categorizeAccountType",
      "isLiabilityCategory",
      "isDebtAccountType",
      "getUkCalendarDate",
    ]) {
      expect(typeof (entry as Record<string, unknown>)[name]).toBe("function");
    }
  });
});
