import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";
import { AccountFacts } from "./AccountFacts";
import type { AccountFactsProps } from "./AccountFacts";

const factsOf = (account: AccountFactsProps["account"]) => {
  render(<AccountFacts account={account} />);
  return [...screen.getByTestId("account-facts").children].map((row) => [
    row.querySelector("dt")?.textContent,
    row.querySelector("dd")?.textContent,
  ]);
};

describe("AccountFacts", () => {
  it("lists a joint savings account's saved details as terms and values, with your share last", () => {
    const facts = factsOf({
      type: "Saving",
      interestRate: 4.5,
      monthlyContribution: 200,
      ownership: "joint",
      sharePercent: 50,
    });
    expect(facts.map(([, value]) => value)).toEqual([
      "Savings",
      "4.5%",
      "£200 (whole amount)",
      "50%",
    ]);
    expect(facts.at(-1)?.[0]).toBe("Your share");
  });

  it("says what is not set, and leaves out what the type does not have", () => {
    expect(factsOf({ type: "Saving" }).filter(([, value]) => value === "Not set")).toHaveLength(2);
  });

  it("shows only the type of a current account with no overdraft saved", () => {
    expect(factsOf({ type: "Current" })).toEqual([["Type", "Current account"]]);
  });
});
