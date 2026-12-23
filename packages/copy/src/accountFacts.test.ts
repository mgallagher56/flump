import { describe, expect, it } from "vite-plus/test";
import { accountFacts } from "./accountFacts.js";

describe("an account's saved details", () => {
  it("lists an account's saved details in its form's names, with Not set where nothing is saved", () => {
    expect(
      accountFacts({
        type: "Saving",
        name: "Rainy day",
        interestRate: 4.25,
        monthlyContribution: 200,
      }),
    ).toEqual([
      { id: "type", label: "Type", value: "Savings" },
      { id: "rate", label: "Interest rate (AER)", value: "4.25%" },
      { id: "monthly", label: "Saved each month", value: "£200" },
    ]);
    expect(
      accountFacts({
        type: "Mortgage",
        name: "Home loan",
        interestRate: null,
        monthlyContribution: "1450",
        ownership: "joint",
        sharePercent: 50,
      }),
    ).toEqual([
      { id: "type", label: "Type", value: "Mortgage" },
      { id: "rate", label: "Interest rate", value: "Not set" },
      { id: "monthly", label: "Monthly payment", value: "£1,450 (whole amount)" },
      { id: "share", label: "Your share", value: "50%" },
    ]);
  });

  it("keeps the pence, says half for a joint account with no share, and no monthly amount for a past pot", () => {
    const facts = accountFacts({
      type: "Mortgage",
      monthlyContribution: 1450.5,
      ownership: "joint",
      sharePercent: null,
    });
    expect(facts.slice(2)).toEqual([
      { id: "monthly", label: "Monthly payment", value: "£1,450.50 (whole amount)" },
      { id: "share", label: "Your share", value: "50%" },
    ]);
    const pot = { type: "Pension", name: "Old pot" };
    expect(accountFacts({ ...pot, isCurrent: true }).map(({ id }) => id)).toContain("monthly");
    expect(accountFacts({ ...pot, isCurrent: false }).map(({ id }) => id)).not.toContain("monthly");
  });

  it("shows a current account's overdraft only once one is saved", () => {
    expect(accountFacts({ type: "Current", name: "Everyday" })).toEqual([
      { id: "type", label: "Type", value: "Current account" },
    ]);
    expect(
      accountFacts({ type: "Current", name: "Everyday", creditLimit: 500, interestRate: 39.9 })[1],
    ).toEqual({ id: "overdraft", label: "Overdraft", value: "£500, 39.9% interest" });
  });
});
