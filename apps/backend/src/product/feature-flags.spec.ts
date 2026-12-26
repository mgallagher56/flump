import { FEATURE_KEYS } from "@flump/api-contract";
import type { FeatureKey, FeatureState } from "@flump/api-contract";
import { describe, expect, it } from "vite-plus/test";
import {
  effectiveStateOf as effectiveStateIn,
  featuresOnFor as featuresOnIn,
  isOnFor,
  stateOf as stateIn,
} from "../features/switches";
import { MORTGAGE_AREA } from "../modules/finance/mortgage-area";
import { FEATURE_DEFAULTS, FLUMP_SWITCHES } from "./feature-flags";

type Saved = ReadonlyMap<FeatureKey, FeatureState>;
const stateOf = (key: FeatureKey, states: Saved) => stateIn(FLUMP_SWITCHES, key, states);
const effectiveStateOf = (key: FeatureKey, states: Saved) =>
  effectiveStateIn(FLUMP_SWITCHES, key, states);
const featuresOnFor = (states: Saved, tester: boolean) =>
  featuresOnIn(FLUMP_SWITCHES, states, tester);

const saved = (entries: Array<[FeatureKey, FeatureState]>) => new Map(entries);

/** The areas nobody has until the owner opens them. A new area joins this list and starts off. */
const OFF_BY_DEFAULT: ReadonlySet<FeatureKey> = new Set<FeatureKey>([
  "aiSetUp",
  "allowances",
  "appColours",
  "ask",
  "breathingRoomTarget",
  "budgetDates",
  "business",
  "clearView",
  "dateReminders",
  "driveReceipts",
  "exampleView",
  "goalsInOrder",
  "helpCentre",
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

  // The write inside an account's transaction asks MORTGAGE_AREA, not the whole list.
  it("holds the Mortgage area to the rules its own writes use", () => {
    expect(FLUMP_SWITCHES.defaults.mortgage).toBe(MORTGAGE_AREA.defaults.mortgage);
    expect(FLUMP_SWITCHES.partOf.mortgage).toBeUndefined();
    expect(FLUMP_SWITCHES.envAllows("mortgage", {}, "user_1")).toBe(true);
  });

  it("an area its product gives no default is off", () => {
    expect(stateIn({ defaults: {} }, "budget", saved([]))).toBe("off");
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
