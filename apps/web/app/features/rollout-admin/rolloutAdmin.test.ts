// @vitest-environment node
import { FEATURE_KEYS, FEATURE_REVIEW_STEPS } from "@flump/api-contract";
import { describe, expect, it } from "vite-plus/test";
import {
  FEATURE_NAME,
  formatRolloutDate,
  isMoveUp,
  missingSteps,
  STATE_OPTIONS,
  STEP_OPTIONS,
} from "./rolloutAdmin";

describe("rollout admin helpers", () => {
  it("names every area once, with no two areas sharing a name", () => {
    const names = FEATURE_KEYS.map((key) => FEATURE_NAME[key]);
    expect(names.every((name) => name.length > 0)).toBe(true);
    expect(new Set(names).size).toBe(FEATURE_KEYS.length);
  });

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

  it("counts only a move to a wider state as moving up", () => {
    expect(isMoveUp("off", "testers")).toBe(true);
    expect(isMoveUp("testers", "on")).toBe(true);
    expect(isMoveUp("off", "on")).toBe(true);
    expect(isMoveUp("on", "on")).toBe(false);
    expect(isMoveUp("on", "testers")).toBe(false);
    expect(isMoveUp("testers", "off")).toBe(false);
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
