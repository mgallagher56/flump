// @vitest-environment node
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import {
  applyHousingStatusChange,
  birthYearFromAge,
  buildOnboardingSeedJobs,
  buildSetupChecklistSteps,
  deriveOnboardingSummary,
  deriveSetupChecklistFlagsFromRows,
  draftFromValues,
  estimateHomeEquity,
  getUkTaxYearContext,
  inferModules,
  isInvalidAge,
  onboardingProfileUpdate,
  REVIEW_STEP,
  selectSetupChecklistSteps,
  STEP_IDS,
  stepHasEntries,
  stepperStates,
  valuesFromProfile,
} from "./onboarding-entry.js";

/** Every module a file reaches through value imports and re-exports (type-only ones are erased). */
function reach(file: string, seen = new Set<string>()): Set<string> {
  if (seen.has(file)) {
    return seen;
  }
  seen.add(file);
  const source = readFileSync(file, "utf8");
  for (const m of source.matchAll(/^(?:import|export)\s+(?!type\b)[^;]*?from\s+"(\.[^"]+)"/gms)) {
    if (m[1]) {
      reach(resolve(dirname(file), m[1].replace(/\.js$/, ".ts")), seen);
    }
  }
  return seen;
}

describe("the onboarding entry", () => {
  it("reaches onboarding, setup-checklist, home-equity and take-home core without vectors or payoff", () => {
    const files = [...reach(resolve(__dirname, "onboarding-entry.ts"))];
    expect(files.some((f) => f.endsWith("/onboarding.ts"))).toBe(true);
    expect(files.some((f) => f.endsWith("/setup-checklist.ts"))).toBe(true);
    expect(files.some((f) => f.endsWith("/home-equity.ts"))).toBe(true);
    expect(files.some((f) => f.endsWith("/uk-take-home-core.ts"))).toBe(true);
    expect(files.filter((f) => f.includes("test-vectors"))).toEqual([]);
    expect(files.some((f) => f.endsWith("tax-year-verification.ts"))).toBe(false);
    expect(files.some((f) => f.endsWith("/uk-take-home.ts"))).toBe(false);
    expect(files.some((f) => f.endsWith("debt-payoff.ts"))).toBe(false);
    expect(files.some((f) => f.endsWith("/health-score.ts"))).toBe(false);
    expect(files.some((f) => f.endsWith("/picture/build.ts"))).toBe(false);
  });

  it("exports what onboarding and the Home checklist use", () => {
    for (const fn of [
      estimateHomeEquity,
      birthYearFromAge,
      isInvalidAge,
      deriveOnboardingSummary,
      inferModules,
      draftFromValues,
      valuesFromProfile,
      onboardingProfileUpdate,
      buildOnboardingSeedJobs,
      stepperStates,
      stepHasEntries,
      applyHousingStatusChange,
      buildSetupChecklistSteps,
      selectSetupChecklistSteps,
      deriveSetupChecklistFlagsFromRows,
      getUkTaxYearContext,
    ]) {
      expect(typeof fn).toBe("function");
    }
    expect(STEP_IDS).toEqual(["income", "housing", "savings", "review"]);
    expect(REVIEW_STEP).toBe(4);
  });
});
