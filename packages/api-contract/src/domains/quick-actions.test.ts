import { describe, expect, it } from "vite-plus/test";
import {
  DEFAULT_QUICK_ACTIONS,
  isQuickActionKey,
  placeQuickAction,
  QUICK_ACTION_KEYS,
  QUICK_ACTION_LABELS,
  QUICK_ACTION_MAX,
  resolveQuickActions,
} from "./quick-actions.js";
import type { QuickActionKey } from "./quick-actions.js";

const all = () => true;
const except =
  (...off: Array<QuickActionKey>) =>
  (key: QuickActionKey) =>
    !off.includes(key);

describe("quick action keys", () => {
  it("are the seven agreed actions, with add expense, add account and check-in as the default", () => {
    expect([...QUICK_ACTION_KEYS]).toEqual([
      "addAccount",
      "addExpense",
      "logWork",
      "checkIn",
      "addDebt",
      "addPensionPot",
      "addSavingsAccount",
    ]);
    expect(DEFAULT_QUICK_ACTIONS).toEqual(["addExpense", "addAccount", "checkIn"]);
    expect(QUICK_ACTION_MAX).toBe(4);
  });

  it("labels every key in en-GB sentence case", () => {
    expect(QUICK_ACTION_LABELS).toEqual({
      addAccount: "Add an account",
      addExpense: "Add a budget expense",
      logWork: "Log work",
      checkIn: "Start monthly check-in",
      addDebt: "Add a debt",
      addPensionPot: "Add a pension pot",
      addSavingsAccount: "Add a savings account",
    });
  });

  it("isQuickActionKey accepts listed keys only", () => {
    expect(isQuickActionKey("logWork")).toBe(true);
    expect(isQuickActionKey("addSavingsAccount")).toBe(true);
    expect(isQuickActionKey("addaccount")).toBe(false);
    expect(isQuickActionKey("accounts")).toBe(false);
    expect(isQuickActionKey(3)).toBe(false);
  });
});

describe("resolveQuickActions", () => {
  it("shows the defaults when nothing is saved", () => {
    expect(resolveQuickActions(null, all)).toEqual(["addExpense", "addAccount", "checkIn"]);
    expect(resolveQuickActions(undefined, all)).toEqual(["addExpense", "addAccount", "checkIn"]);
  });

  it("drops an unavailable default and does not refill", () => {
    expect(resolveQuickActions(null, except("addAccount"))).toEqual(["addExpense", "checkIn"]);
  });

  it("shows a saved pick in the order saved", () => {
    expect(resolveQuickActions(["addDebt", "logWork", "addAccount"], all)).toEqual([
      "addDebt",
      "logWork",
      "addAccount",
    ]);
  });

  it("shows nothing for an empty saved pick, never the defaults", () => {
    expect(resolveQuickActions([], all)).toEqual([]);
  });

  it("drops unavailable keys and leaves the list shorter", () => {
    // logWork is hidden (not self-employed): addDebt and addPensionPot stay, nothing fills in.
    expect(resolveQuickActions(["addDebt", "logWork", "addPensionPot"], except("logWork"))).toEqual(
      ["addDebt", "addPensionPot"],
    );
  });

  it("drops unknown keys and repeats", () => {
    expect(resolveQuickActions(["checkIn", "checkIn", "addHouse", "addDebt"], all)).toEqual([
      "checkIn",
      "addDebt",
    ]);
  });

  it("shows four exactly, and at most the first four kept keys", () => {
    const four = ["addSavingsAccount", "addPensionPot", "addDebt", "checkIn"];
    expect(resolveQuickActions(four, all)).toEqual(four);
    // Five saved: the fifth is cut.
    expect(resolveQuickActions([...four, "logWork"], all)).toEqual(four);
    // Five saved, the second unavailable: the fifth moves up to keep four.
    expect(resolveQuickActions([...four, "logWork"], except("addPensionPot"))).toEqual([
      "addSavingsAccount",
      "addDebt",
      "checkIn",
      "logWork",
    ]);
  });
});

describe("placeQuickAction", () => {
  const pick = ["addExpense", "addAccount", "checkIn"] as const;

  it("puts a new key in a slot, replacing what was there", () => {
    expect(placeQuickAction(pick, 1, "addDebt")).toEqual(["addExpense", "addDebt", "checkIn"]);
  });

  it("fills an empty slot after the others", () => {
    expect(placeQuickAction(pick, 3, "addDebt")).toEqual([
      "addExpense",
      "addAccount",
      "checkIn",
      "addDebt",
    ]);
  });

  it("swaps a key already in another slot", () => {
    expect(placeQuickAction(pick, 0, "checkIn")).toEqual(["checkIn", "addAccount", "addExpense"]);
  });

  it("swaps the first two when the second is put first", () => {
    expect(placeQuickAction(pick, 0, "addAccount")).toEqual([
      "addAccount",
      "addExpense",
      "checkIn",
    ]);
  });

  it("putting a key in the slot it already holds changes nothing", () => {
    expect(placeQuickAction(pick, 2, "checkIn")).toEqual([...pick]);
  });

  it("moving a key into an empty slot leaves no gap where it was", () => {
    expect(placeQuickAction(pick, 3, "addExpense")).toEqual([
      "addAccount",
      "checkIn",
      "addExpense",
    ]);
  });

  it("empties a slot and closes the gap; emptying an empty slot changes nothing", () => {
    expect(placeQuickAction(pick, 0, null)).toEqual(["addAccount", "checkIn"]);
    expect(placeQuickAction(["addExpense"], 2, null)).toEqual(["addExpense"]);
  });

  it("takes the last slot, and ignores a slot outside the four", () => {
    // Slot 3 is the fourth and last (QUICK_ACTION_MAX is 4); 4 and -1 are outside.
    expect(placeQuickAction(pick, QUICK_ACTION_MAX - 1, "addDebt")).toHaveLength(4);
    expect(placeQuickAction(pick, QUICK_ACTION_MAX, "addDebt")).toEqual([...pick]);
    expect(placeQuickAction(pick, -1, "addDebt")).toEqual([...pick]);
    expect(placeQuickAction(pick, 1.5, "addDebt")).toEqual([...pick]);
  });

  it("does not change the pick it is given", () => {
    const given: Array<QuickActionKey> = ["addExpense", "addAccount"];
    placeQuickAction(given, 0, "addAccount");
    expect(given).toEqual(["addExpense", "addAccount"]);
  });
});

describe("placeQuickAction with a slot that is not one of the four", () => {
  it.each([-1, 0.5, Number.NaN, 4])(
    "changes nothing for slot %s, even for a key already picked",
    (slot) => {
      expect(placeQuickAction(["addDebt", "logWork"], slot, "addDebt")).toEqual([
        "addDebt",
        "logWork",
      ]);
    },
  );
});
