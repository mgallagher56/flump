import {
  isQuickActionAvailable,
  placeQuickAction,
  quickActionsPickOf,
  resolveMobileQuickActions,
} from "./quickActions";

describe("quick actions", () => {
  it("with no profile read, or nothing saved, the three defaults in the contract's order", () => {
    expect(resolveMobileQuickActions(undefined)).toEqual(["addExpense", "addAccount", "checkIn"]);
    expect(resolveMobileQuickActions({ quickActions: null, enabledPages: [] })).toEqual([
      "addExpense",
      "addAccount",
      "checkIn",
    ]);
  });

  it("keeps the saved order and an empty pick as none", () => {
    expect(
      resolveMobileQuickActions({ quickActions: ["checkIn", "addDebt"], enabledPages: [] }),
    ).toEqual(["checkIn", "addDebt"]);
    expect(resolveMobileQuickActions({ quickActions: [], enabledPages: [] })).toEqual([]);
  });

  it("hides an action whose page is switched off, without refilling", () => {
    expect(
      resolveMobileQuickActions({
        quickActions: ["addDebt", "addPensionPot", "addSavingsAccount", "addExpense"],
        enabledPages: ["accounts", "pension"],
      }),
    ).toEqual(["addPensionPot"]);
    // The defaults too: Budget off leaves Add an account and the check-in.
    expect(resolveMobileQuickActions({ quickActions: null, enabledPages: ["accounts"] })).toEqual([
      "addAccount",
      "checkIn",
    ]);
  });

  it("offers Log work only to the self-employed or with Self Assessment on", () => {
    const pick = { quickActions: ["logWork", "checkIn"] };
    expect(resolveMobileQuickActions({ ...pick, enabledPages: [] })).toEqual(["checkIn"]);
    expect(
      resolveMobileQuickActions({ ...pick, enabledPages: [], employmentType: "self-employed" }),
    ).toEqual(["logWork", "checkIn"]);
    expect(resolveMobileQuickActions({ ...pick, enabledPages: ["accounts", "tax"] })).toEqual([
      "logWork",
      "checkIn",
    ]);
  });

  it("the check-in belongs to no switchable page; the others follow theirs", () => {
    expect(isQuickActionAvailable(["tax"], "checkIn")).toBe(true);
    expect(isQuickActionAvailable(["tax"], "addAccount")).toBe(false);
    expect(isQuickActionAvailable(["accounts"], "addAccount")).toBe(true);
    // Nothing stored is the default set: Accounts, Budget, Debt, Savings, Pension, Mortgage.
    expect(isQuickActionAvailable(null, "addDebt")).toBe(true);
  });

  it("Settings' pick shows unavailable keys too, drops unknown ones and keeps at most four", () => {
    expect(quickActionsPickOf(["logWork", "nope", "checkIn"])).toEqual(["logWork", "checkIn"]);
    expect(
      quickActionsPickOf(["addAccount", "addExpense", "logWork", "checkIn", "addDebt"]),
    ).toEqual(["addAccount", "addExpense", "logWork", "checkIn"]);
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

    it("moving a key into an empty slot leaves no gap where it was", () => {
      expect(placeQuickAction(pick, 3, "addExpense")).toEqual([
        "addAccount",
        "checkIn",
        "addExpense",
      ]);
    });

    it("empties a slot and closes the gap", () => {
      expect(placeQuickAction(pick, 0, null)).toEqual(["addAccount", "checkIn"]);
    });

    it("ignores a slot outside the four", () => {
      expect(placeQuickAction(pick, 4, "addDebt")).toEqual([...pick]);
      expect(placeQuickAction(pick, -1, "addDebt")).toEqual([...pick]);
    });
  });
});
