import { describe, expect, it } from "vite-plus/test";
import { HOUSEHOLD_BUDGET, HOUSEHOLD_BUDGET_SHARING } from "./householdBudget.js";

describe("the shared budget words (E34 C5)", () => {
  it("says what a switch gives away before it is used (DPIA 12C)", () => {
    const { hint, accountsHint } = HOUSEHOLD_BUDGET_SHARING;
    expect(hint).toContain("can add up the lines you share");
    expect(hint).toContain("monthly amount at your share and whether it is joint");
    expect(hint).toContain(
      "Essential lines and debt payments also count towards shared breathing room",
    );
    expect(hint).toContain("even if the account is not shared");
    expect(hint).toContain("Income can never be shared");
    expect(accountsHint).toContain("a shared debt adds its minimum payment");
    // Both places that say which accounts count say which do not.
    expect(accountsHint).toContain("except children's accounts");
    expect(HOUSEHOLD_BUDGET.breathingBasis).toContain("Children's accounts are left out.");
  });

  it("never says whose item is missing, and never asks anyone to share (G3)", () => {
    for (const line of Object.values(HOUSEHOLD_BUDGET.breathingMissing)) {
      expect(line).toMatch(/^Not worked out: the shared items include no /);
      expect(line).not.toMatch(/you|other person|share (a|an|your)|ask/i);
    }
  });
});
