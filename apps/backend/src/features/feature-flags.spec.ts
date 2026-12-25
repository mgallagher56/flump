import { FEATURE_KEYS } from "@flump/api-contract";
import type { FeatureKey, FeatureState } from "@flump/api-contract";
import { describe, expect, it } from "vite-plus/test";
import {
  effectiveStateOf,
  FEATURE_DEFAULTS,
  featuresOnFor,
  isOnFor,
  stateOf,
} from "./feature-flags";

const saved = (entries: Array<[FeatureKey, FeatureState]>) => new Map(entries);

/** The areas nobody has until the owner opens them. A new area joins this list and starts off. */
const OFF_BY_DEFAULT: ReadonlySet<FeatureKey> = new Set<FeatureKey>([
  "aiSetUp",
  "allowances",
  "ask",
  "breathingRoomTarget",
  "budgetDates",
  "business",
  "clearView",
  "dateReminders",
  "driveReceipts",
  "exampleView",
  "goalsInOrder",
  "helpSignposts",
  "homeCharts",
  "homeWidget",
  "mailingList",
  "moneyInOut",
  "nextYearPlan",
  "overpayBesidePension",
  "parentalLeave",
  "plans",
  "plus",
  "plusForTwo",
  "receiptReading",
  "retirementFinalSalary",
  "retirementLifetimeIsa",
  "retirementLowerPay",
  "retirementMonthly",
  "retirementSpendingByAge",
  "splitCosts",
  "taxPot",
  "viewAccess",
  "yearPlan",
  "yearlyBills",
  "yourYear",
]);

/** Every area on by default, less those named. */
const onExcept = (...closed: Array<FeatureKey>) =>
  FEATURE_KEYS.filter((key) => !OFF_BY_DEFAULT.has(key) && !closed.includes(key));

describe("rollout flag rules", () => {
  it("every area is on by default except those listed as off", () => {
    expect(Object.keys(FEATURE_DEFAULTS).sort()).toEqual([...FEATURE_KEYS].sort());
    for (const key of FEATURE_KEYS) {
      expect(FEATURE_DEFAULTS[key], key).toBe(OFF_BY_DEFAULT.has(key) ? "off" : "on");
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

  it("holds the plan for two to the state of Flump Plus itself", () => {
    const of = (plus: FeatureState, two: FeatureState) =>
      effectiveStateOf(
        "plusForTwo",
        saved([
          ["plus", plus],
          ["plusForTwo", two],
        ]),
      );
    expect(of("off", "on")).toBe("off");
    expect(of("testers", "on")).toBe("testers");
    expect(of("on", "testers")).toBe("testers");
    expect(of("on", "on")).toBe("on");
    expect(of("on", "off")).toBe("off");
    expect(featuresOnFor(saved([["plusForTwo", "on"]]), true)).not.toContain("plusForTwo");
  });

  it("never opens saved plans to more people than budget dates", () => {
    const of = (dates: FeatureState, plans: FeatureState) =>
      effectiveStateOf(
        "plans",
        saved([
          ["budgetDates", dates],
          ["plans", plans],
        ]),
      );
    expect(of("off", "on")).toBe("off");
    expect(of("testers", "on")).toBe("testers");
    expect(of("on", "testers")).toBe("testers");
    expect(of("on", "on")).toBe("on");
    expect(of("on", "off")).toBe("off");
    expect(featuresOnFor(saved([["plans", "on"]]), true)).not.toContain("plans");
  });

  it("closes Plan next year with the area its own area is part of", () => {
    for (const dates of ["on", "testers", "off"] as const) {
      const states = saved([
        ["budgetDates", dates],
        ["plans", "on"],
        ["nextYearPlan", "on"],
      ]);
      expect(effectiveStateOf("nextYearPlan", states)).toBe(dates);
    }
  });

  it("lists the areas on for a caller in FEATURE_KEYS order", () => {
    const states = saved([
      ["savings", "testers"],
      ["debt", "off"],
      ["pay", "on"],
    ]);
    const everyone = featuresOnFor(states, false);
    expect(everyone.slice(0, 3)).toEqual(["pay", "budget", "checkIn"]);
    expect(everyone).toEqual(onExcept("savings", "debt"));
    expect(featuresOnFor(states, true)).toEqual(onExcept("debt"));
  });
});
