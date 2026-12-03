import { accountTypeTile, GROUP_TILE } from "./accountTiles";

describe("accountTypeTile", () => {
  it.each([
    ["Current", "wallet", "sage"],
    ["Saving", "piggy-bank", "sage"],
    ["Investment", "chart-line", "sage"],
    ["Pension", "shield-check", "sky"],
    ["Property", "house", "teal"],
    ["Owed", "users", "sage"],
    ["Mortgage", "house", "apricot"],
    ["Credit Card", "credit-card", "apricot"],
    ["Loan", "hand-coins", "apricot"],
    ["Overdraft", "landmark", "apricot"],
    ["Student Loan", "hand-coins", "apricot"],
  ])("%s is web's %s glyph in %s", (type, name, tone) => {
    expect(accountTypeTile(type)).toEqual({ name, tone });
  });

  it("an unknown type takes the wallet in teal, never nothing", () => {
    expect(accountTypeTile("Bonds from a later backend")).toEqual({ name: "wallet", tone: "teal" });
  });

  it("no debt tile is rose: debt is apricot", () => {
    for (const type of ["Mortgage", "Credit Card", "Loan", "Overdraft", "Student Loan"]) {
      expect(accountTypeTile(type).tone).toBe("apricot");
    }
    expect(GROUP_TILE.owe.tone).toBe("apricot");
  });
});
