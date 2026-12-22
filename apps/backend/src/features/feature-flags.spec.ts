import { FEATURE_KEYS } from "@flump/api-contract";
import type { FeatureKey, FeatureState } from "@flump/api-contract";
import { describe, expect, it } from "vite-plus/test";
import { FEATURE_DEFAULTS, featuresOnFor, isOnFor, stateOf } from "./feature-flags";

const saved = (entries: Array<[FeatureKey, FeatureState]>) => new Map(entries);

describe("rollout flag rules", () => {
  it("every area that existed on 12 Dec 2026 defaults to on, and plus, ask, budgetDates, driveReceipts and parentalLeave default to off", () => {
    expect(Object.keys(FEATURE_DEFAULTS).sort()).toEqual([...FEATURE_KEYS].sort());
    expect(FEATURE_DEFAULTS.plus).toBe("off");
    expect(FEATURE_DEFAULTS.ask).toBe("off");
    expect(FEATURE_DEFAULTS.budgetDates).toBe("off");
    expect(FEATURE_DEFAULTS.driveReceipts).toBe("off");
    expect(FEATURE_DEFAULTS.parentalLeave).toBe("off");
    for (const key of FEATURE_KEYS) {
      if (
        key === "plus" ||
        key === "ask" ||
        key === "budgetDates" ||
        key === "driveReceipts" ||
        key === "parentalLeave"
      ) {
        continue;
      }
      expect(FEATURE_DEFAULTS[key], key).toBe("on");
    }
  });

  it("a saved state wins over the default", () => {
    expect(stateOf("budget", saved([]))).toBe("on");
    expect(stateOf("plus", saved([]))).toBe("off");
    expect(stateOf("plus", saved([["plus", "testers"]]))).toBe("testers");
    expect(stateOf("budget", saved([["budget", "off"]]))).toBe("off");
    expect(stateOf("budget", saved([["savings", "off"]]))).toBe("on");
  });

  it("on is on for everyone, testers only for a tester, off for nobody", () => {
    expect(isOnFor("on", false)).toBe(true);
    expect(isOnFor("on", true)).toBe(true);
    expect(isOnFor("testers", true)).toBe(true);
    expect(isOnFor("testers", false)).toBe(false);
    expect(isOnFor("off", true)).toBe(false);
    expect(isOnFor("off", false)).toBe(false);
  });

  it("lists the areas on for a caller in FEATURE_KEYS order", () => {
    const states = saved([
      ["savings", "testers"],
      ["debt", "off"],
      ["pay", "on"],
    ]);
    const everyone = featuresOnFor(states, false);
    expect(everyone).not.toContain("savings");
    expect(everyone).not.toContain("debt");
    expect(everyone).not.toContain("plus");
    expect(everyone).not.toContain("ask");
    expect(everyone).not.toContain("budgetDates");
    expect(everyone).not.toContain("driveReceipts");
    expect(everyone.slice(0, 3)).toEqual(["pay", "budget", "checkIn"]);
    expect(everyone).not.toContain("parentalLeave");
    // savings, debt, plus, ask, budgetDates, driveReceipts and parentalLeave are off for everyone.
    expect(everyone).toHaveLength(FEATURE_KEYS.length - 7);

    const tester = featuresOnFor(states, true);
    expect(tester).toContain("savings");
    expect(tester).not.toContain("debt");
    expect(tester).not.toContain("plus");
    expect(tester).not.toContain("budgetDates");
    expect(tester).not.toContain("driveReceipts");
    expect(tester).not.toContain("parentalLeave");
    // debt, plus, ask, budgetDates, driveReceipts and parentalLeave are off for a tester too.
    expect(tester).toHaveLength(FEATURE_KEYS.length - 6);
  });
});
