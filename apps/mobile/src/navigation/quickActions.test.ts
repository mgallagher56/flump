import {
  isQuickActionAvailable,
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

  it("offers Log work only with the invoicing switch on (owner, 16 Dec 2026)", () => {
    const pick = { quickActions: ["logWork", "checkIn"] };
    expect(resolveMobileQuickActions({ ...pick, enabledPages: [] })).toEqual(["checkIn"]);
    expect(
      resolveMobileQuickActions({ ...pick, enabledPages: [], employmentType: "self-employed" }),
    ).toEqual(["checkIn"]);
    expect(resolveMobileQuickActions({ ...pick, enabledPages: ["accounts", "tax"] })).toEqual([
      "checkIn",
    ]);
    expect(resolveMobileQuickActions({ ...pick, enabledPages: ["accounts", "invoicing"] })).toEqual(
      ["logWork", "checkIn"],
    );
  });

  it("each action follows its page; the check-in follows Accounts, as on web", () => {
    expect(isQuickActionAvailable(["tax"], "checkIn")).toBe(false);
    expect(isQuickActionAvailable(["accounts"], "checkIn")).toBe(true);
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

  it("drops an action whose page is only for the UK outside it", () => {
    const profile = {
      quickActions: ["addPensionPot", "addExpense"],
      enabledPages: ["accounts", "budget", "pension"],
    };
    expect(resolveMobileQuickActions({ ...profile, country: "GB" })).toEqual([
      "addPensionPot",
      "addExpense",
    ]);
    expect(resolveMobileQuickActions({ ...profile, country: "IE" })).toEqual(["addExpense"]);
  });
});
