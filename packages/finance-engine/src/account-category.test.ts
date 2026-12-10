import { describe, expect, it } from "vite-plus/test";
import {
  BREATHING_ROOM_COUNTS_PENSIONS,
  categorizeAccountType,
  countsTowardBreathingRoom,
  isLiabilityCategory,
} from "./account-category.js";

describe("categorizeAccountType", () => {
  it("puts a missing or empty type in other", () => {
    expect(categorizeAccountType(null)).toBe("other");
    expect(categorizeAccountType(undefined)).toBe("other");
    expect(categorizeAccountType("")).toBe("other");
  });

  it.each([
    ["Current", "cash"],
    ["checking", "cash"],
    ["Saving", "savings"],
    ["Savings", "savings"],
    ["Investment", "investments"],
    ["Investments", "investments"],
    ["ISA", "investments"],
    ["GIA", "investments"],
    ["Pension", "pensions"],
    ["Pensions", "pensions"],
    ["SIPP", "pensions"],
    ["Credit Card", "debt"],
    ["credit_card", "debt"],
    ["Loan", "debt"],
    // No longer a type (owner, 10 December 2026): a stray value is read as other, never debt.
    ["Overdraft", "other"],
    ["Property", "property"],
    ["Student Loan", "studentLoans"],
    ["student_loan", "studentLoans"],
    ["Mortgage", "mortgages"],
    ["Mortgages", "mortgages"],
  ] as const)("reads %s as %s", (type, category) => {
    expect(categorizeAccountType(type)).toBe(category);
  });

  it("ignores case and surrounding spaces", () => {
    expect(categorizeAccountType("  savings  ")).toBe("savings");
  });

  it("puts money owed to the user in other, never debt", () => {
    expect(categorizeAccountType("Owed")).toBe("other");
  });
});

describe("isLiabilityCategory", () => {
  it("is true only for debt and mortgages", () => {
    expect(isLiabilityCategory("debt")).toBe(true);
    expect(isLiabilityCategory("mortgages")).toBe(true);
    expect(isLiabilityCategory("studentLoans")).toBe(false);
    expect(isLiabilityCategory("savings")).toBe(false);
  });
});

describe("countsTowardBreathingRoom (owner, 4 December 2026)", () => {
  it("counts current, savings and investment accounts", () => {
    expect(countsTowardBreathingRoom("cash")).toBe(true);
    expect(countsTowardBreathingRoom("savings")).toBe(true);
    expect(countsTowardBreathingRoom("investments")).toBe(true);
  });

  it("leaves pensions out while the switch is off", () => {
    expect(BREATHING_ROOM_COUNTS_PENSIONS).toBe(false);
    expect(countsTowardBreathingRoom("pensions")).toBe(false);
  });

  it("never counts debts, mortgages, property, student loans or other", () => {
    for (const category of ["debt", "mortgages", "property", "studentLoans", "other"] as const) {
      expect(countsTowardBreathingRoom(category)).toBe(false);
    }
  });
});
