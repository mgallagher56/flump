// @vitest-environment node
import { FEATURE_KEYS, QUICK_ACTION_KEYS } from "@flump/api-contract";
import type { FeatureKey } from "@flump/api-contract";
import { describe, expect, it } from "vite-plus/test";
import {
  addMenuActionsFor,
  isQuickActionAreaOn,
  isQuickActionAvailable,
  LOG_WORK_ROUTE,
  QUICK_ACTION_ROUTES,
  quickActionsFor,
} from "./quickActions";

describe("QUICK_ACTION_ROUTES", () => {
  it("gives every quick action its deep link", () => {
    expect(QUICK_ACTION_ROUTES).toEqual({
      addAccount: "/app/accounts?add=1",
      addExpense: "/app/budget?add=1",
      logWork: "/app/invoicing#log-work",
      checkIn: "/app/accounts?checkIn=1",
      addDebt: "/app/debt?add=1",
      addPensionPot: "/app/pension?add=1",
      addSavingsAccount: "/app/savings?add=1",
    });
    expect(Object.keys(QUICK_ACTION_ROUTES).sort()).toEqual([...QUICK_ACTION_KEYS].sort());
  });

  it("reuses the Work log link agreed with Home rather than a second one", () => {
    expect(QUICK_ACTION_ROUTES.logWork).toBe(LOG_WORK_ROUTE);
  });
});

describe("isQuickActionAvailable", () => {
  it("follows each action's page switch in Sections you use", () => {
    const on = ["accounts", "pension"];
    expect(isQuickActionAvailable(on, "addAccount")).toBe(true);
    expect(isQuickActionAvailable(on, "checkIn")).toBe(true);
    expect(isQuickActionAvailable(on, "addPensionPot")).toBe(true);
    expect(isQuickActionAvailable(on, "addExpense")).toBe(false);
    expect(isQuickActionAvailable(on, "addDebt")).toBe(false);
    expect(isQuickActionAvailable(on, "addSavingsAccount")).toBe(false);
    expect(isQuickActionAvailable(["savings", "debt", "budget"], "addSavingsAccount")).toBe(true);
    expect(isQuickActionAvailable(["savings", "debt", "budget"], "addDebt")).toBe(true);
    expect(isQuickActionAvailable(["savings", "debt", "budget"], "addExpense")).toBe(true);
    expect(isQuickActionAvailable(["savings", "debt", "budget"], "addAccount")).toBe(false);
  });

  it("offers Log work only when isSelfEmployedWorkVisible: the invoicing switch on", () => {
    expect(isQuickActionAvailable([], "logWork")).toBe(false);
    expect(isQuickActionAvailable(["accounts", "invoicing"], "logWork")).toBe(true);
    // Self Assessment alone no longer brings it (owner, 16 Dec 2026).
    expect(isQuickActionAvailable(["accounts", "tax"], "logWork")).toBe(false);
  });
});

describe("quickActionsFor", () => {
  it("nothing saved: the defaults, in order", () => {
    expect(quickActionsFor({ quickActions: null, enabledPages: [] })).toEqual([
      "addExpense",
      "addAccount",
      "checkIn",
    ]);
  });

  it("keeps the saved order and drops actions whose page is off, without refilling", () => {
    expect(
      quickActionsFor({
        quickActions: ["addDebt", "logWork", "addExpense", "addAccount"],
        enabledPages: ["accounts", "debt"],
      }),
    ).toEqual(["addDebt", "addAccount"]);
  });

  it("the invoicing switch brings Log work back", () => {
    expect(
      quickActionsFor({ quickActions: ["logWork"], enabledPages: ["accounts", "invoicing"] }),
    ).toEqual(["logWork"]);
  });

  it("an empty saved pick shows no quick actions", () => {
    expect(quickActionsFor({ quickActions: [], enabledPages: [] })).toEqual([]);
  });
});

/** Every rollout flag on except the ones named. */
const openAllBut = (...closed: Array<FeatureKey>) =>
  FEATURE_KEYS.filter((k) => !closed.includes(k));

describe("quick actions and rollout flags", () => {
  const allPages = ["accounts", "budget", "debt", "savings", "pension", "mortgage", "tax"];

  it("drops an action whose page's area or own area is closed", () => {
    const profile = {
      quickActions: ["addExpense", "checkIn", "addDebt"],
      enabledPages: allPages,
    };
    expect(quickActionsFor(profile, openAllBut())).toEqual(["addExpense", "checkIn", "addDebt"]);
    expect(quickActionsFor(profile, openAllBut("debt", "checkIn"))).toEqual(["addExpense"]);
  });

  it("isQuickActionAreaOn follows the action's own flag and its page's", () => {
    expect(isQuickActionAreaOn("logWork", openAllBut("workLog"))).toBe(false);
    expect(isQuickActionAreaOn("logWork", openAllBut("selfAssessment"))).toBe(true);
    expect(isQuickActionAreaOn("addAccount", openAllBut("accountsList"))).toBe(false);
    expect(isQuickActionAreaOn("addAccount", null)).toBe(true);
  });
});

describe("addMenuActionsFor", () => {
  it("adds Log work for anyone with invoicing on, after the actions they picked", () => {
    expect(addMenuActionsFor({ quickActions: null, enabledPages: [] })).toEqual([
      "addExpense",
      "addAccount",
      "checkIn",
    ]);
    expect(
      addMenuActionsFor({ quickActions: ["addDebt"], enabledPages: ["debt", "invoicing"] }),
    ).toEqual(["addDebt", "logWork"]);
    expect(
      addMenuActionsFor({
        quickActions: ["logWork", "addDebt"],
        enabledPages: ["debt", "invoicing"],
      }),
    ).toEqual(["logWork", "addDebt"]);
  });
});
