// @vitest-environment node
import { FEATURE_REVIEW_STEPS } from "@flump/api-contract";
import type { FeatureState } from "@flump/api-contract";
import { describe, expect, it } from "vite-plus/test";
import {
  changesForEveryone,
  countAreas,
  formatRolloutDate,
  matchesSearch,
  missingSteps,
  nameAreas,
  STATE_OPTIONS,
  STEP_OPTIONS,
  versionOf,
} from "./rolloutAdmin";

const one = (from: FeatureState, to: FeatureState) => changesForEveryone([{ state: from }], to);

describe("rollout admin helpers", () => {
  it("offers the states and steps in the contract's order", () => {
    expect(STATE_OPTIONS.map((o) => o.label)).toEqual(["Off", "Testers", "On"]);
    expect(STEP_OPTIONS.map((o) => o.value)).toEqual([...FEATURE_REVIEW_STEPS]);
    expect(STEP_OPTIONS[0].label).toBe("Walk-through on web and phone");
  });

  it("lists the steps with no record, in checklist order", () => {
    expect(missingSteps([])).toEqual([...FEATURE_REVIEW_STEPS]);
    expect(missingSteps([{ step: "copy" }, { step: "walkThrough" }, { step: "copy" }])).toEqual([
      "automatedTests",
      "accessibility",
      "signOff",
      "phoneOffline",
      "testerWeek",
    ]);
    expect(missingSteps(FEATURE_REVIEW_STEPS.map((step) => ({ step })))).toEqual([]);
  });

  it("finds an area by any of its words, in any order and case", () => {
    expect(matchesSearch("mortgageEstimates", "")).toBe(true);
    expect(matchesSearch("mortgageEstimates", " ESTIMATES mort ")).toBe(true);
    expect(matchesSearch("mortgageEstimates", "mortgage pension")).toBe(false);
    // The name shown, not the key: `bankSync` is "Connected banks".
    expect(matchesSearch("bankSync", "connected")).toBe(true);
    expect(matchesSearch("bankSync", "sync")).toBe(false);
  });

  it("counts a change as one for everyone only when it goes to or from On", () => {
    expect([one("off", "on"), one("testers", "on")]).toEqual([true, true]);
    expect([one("on", "off"), one("on", "testers")]).toEqual([true, true]);
    expect([one("off", "testers"), one("testers", "off"), one("on", "on")]).toEqual([
      false,
      false,
      false,
    ]);
    expect(changesForEveryone([{ state: "off" }, { state: "on" }], "testers")).toBe(true);
    expect(changesForEveryone([], "on")).toBe(false);
  });

  it("counts and names areas", () => {
    expect([countAreas(1), countAreas(2)]).toEqual(["1 area", "2 areas"]);
    expect(nameAreas(["debt"])).toBe("Debt");
    expect(nameAreas(["debt", "bankSync", "plus"])).toBe("Debt, Connected banks and Flump Plus");
  });

  it("gives a version only for a saved state", () => {
    const updatedAt = "2026-12-15T09:30:00.123Z";
    expect(versionOf({ saved: true, updatedAt })).toBe(updatedAt);
    expect(versionOf({ saved: false, updatedAt: null })).toBeNull();
  });

  it("formats a calendar date as that day and a timestamp as its UTC day", () => {
    expect(formatRolloutDate("2026-12-04")).toBe("4 Dec 2026");
    // 23:30 UTC on 31 Dec is still 31 Dec in the UK (GMT).
    expect(formatRolloutDate("2026-12-31T23:30:00.000Z")).toBe("31 Dec 2026");
    // 23:30 UTC on 30 June is 00:30 on 1 July in the UK (BST): the UK day.
    expect(formatRolloutDate("2026-06-30T23:30:00.000Z")).toBe("1 Jul 2026");
    expect(formatRolloutDate("not a date")).toBe("not a date");
  });
});
