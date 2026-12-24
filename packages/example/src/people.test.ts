import { FEATURE_KEYS } from "@flump/api-contract";
import { EXAMPLE_IDS, EXAMPLE_WORDS } from "@flump/copy/example";
import { describe, expect, it } from "vite-plus/test";
import { exampleDetails } from "./details.js";
import {
  EXAMPLE_PEOPLE,
  examplesOffered,
  householdAccounts,
  householdBudget,
  householdFacts,
} from "./people.js";

const accountsOf = (id: "renting" | "mortgage") =>
  Object.fromEntries(
    householdAccounts(EXAMPLE_PEOPLE[id].household).map((a) => [
      a.name,
      { balance: a.balance, change: a.monthlyChange },
    ]),
  );

describe("the examples", () => {
  it("are offered once every area they are about is open to everyone", () => {
    expect(examplesOffered(FEATURE_KEYS)).toEqual(["renting", "mortgage"]);
    expect(examplesOffered(FEATURE_KEYS.filter((key) => key !== "mortgage"))).toEqual(["renting"]);
    expect(examplesOffered(FEATURE_KEYS.filter((key) => key !== "budget"))).toEqual([]);
    expect(examplesOffered([])).toEqual([]);
  });

  it("give Renting a budget that adds up", () => {
    // Out: 750 + 260 + 25 + 260 + 120 + 180 + 50 + 150 = 1,795. In: 1,993. Left: 198.
    const rows = householdBudget(EXAMPLE_PEOPLE.renting.household);
    const total = (income: boolean) =>
      rows.filter((r) => r.isIncome === income).reduce((sum, r) => sum + r.amount, 0);
    expect([total(true), total(false)]).toEqual([1993, 1795]);
  });

  it("draw each account's history back from what a month does to it", () => {
    expect(accountsOf("renting")).toEqual({
      "Easy access savings": { balance: 2000, change: 150 },
      // 30,000 x (5% + 3%) / 12 = 200.
      "Workplace pension": { balance: 5000, change: 200 },
      // 1,000 x 22.9% / 12 = 19.08 interest; 50 - 19.08 = 30.92 repaid.
      "Credit card": { balance: 1000, change: -30.92 },
    });
    // 155,000 x 4.19% / 12 = 541.21 interest; 800 - 541.21 = 258.79 repaid. The home stays.
    expect(accountsOf("mortgage")).toMatchObject({
      "Residential Mortgage": { balance: 155_000, change: -258.79 },
      "Home (your estimate)": { balance: 175_000, change: 0 },
    });
  });

  it("say the figures they hold", () => {
    expect(exampleDetails("renting")).toEqual([
      { label: "Salary", value: "£30,000 a year" },
      { label: "Take-home pay", value: "£1,993 a month" },
      { label: "Rent", value: "£750 a month" },
      { label: "Savings", value: "£2,000" },
      { label: "Pension", value: "£5,000" },
      { label: "Credit card", value: "£1,000 owed" },
    ]);
    expect(exampleDetails("mortgage")).toEqual([
      { label: "Salary", value: "£35,000 a year" },
      { label: "Take-home pay", value: "£2,277 a month" },
      { label: "Home estimate", value: "£175,000" },
      { label: "Mortgage", value: "£155,000 owed" },
      { label: "Savings", value: "£5,000" },
      { label: "Pension", value: "£21,000" },
      { label: "Card and loan", value: "£6,000 owed" },
    ]);
  });

  it.each(EXAMPLE_IDS)("describe %s with its own figures and no others", (id) => {
    const held = new Set(exampleDetails(id).map(({ value }) => /£[\d,]+/.exec(value)?.[0]));
    const said = EXAMPLE_WORDS[id].description.match(/£[\d,]+/g) ?? [];
    expect(said.length).toBeGreaterThan(0);
    expect(said.filter((amount) => !held.has(amount))).toEqual([]);
  });

  it("save the take-home the engine works out from the salary", () => {
    for (const id of EXAMPLE_IDS) {
      const { annualSalary, monthlyTakeHome } = householdFacts(EXAMPLE_PEOPLE[id].household);
      const salary = annualSalary ?? 0;
      // A 5% pension from pay, 20% tax over 12,570 and 8% National Insurance over 12,570.
      const taxed = salary * 0.95 - 12_570;
      const year = salary * 0.95 - taxed * 0.2 - (salary - 12_570) * 0.08;
      expect(monthlyTakeHome).toBe(Math.round(year / 12));
    }
  });
});
