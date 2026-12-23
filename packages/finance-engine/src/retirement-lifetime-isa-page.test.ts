import { describe, expect, it } from "vite-plus/test";
import type { RetirementSavedPlanInput } from "./retirement-input.js";
import {
  retirementArgsFromSaved,
  selectRetirementPage,
  selectRetirementScenario,
} from "./retirement-page.js";

/** The page's words for a Lifetime ISA. Figures are signed cases A and C (23 December 2026). */
const NOW = new Date("2026-12-23T12:00:00Z");
const pounds = (n: number) => `£${n.toLocaleString("en-GB")}`;

const argsOf = (
  plan: Partial<RetirementSavedPlanInput> = {},
  { bonus = true, monthly = 200, birthYear = 1986, accountSubtype = "lifetime_isa" } = {},
) => ({
  ...retirementArgsFromSaved(
    {
      userProfile: { birthYear, housingStatus: "own_outright" },
      accounts: [
        {
          id: "isa",
          name: "My ISA",
          type: "Saving",
          accountSubtype,
          balance: 20_000,
          monthlyContribution: monthly,
          interestRate: 2,
        },
      ],
      budgetEntries: [],
      retirementPlan: { retirementAge: 55, planToAge: 90, inflationRate: 0.02, ...plan },
    },
    NOW,
  ),
  countLifetimeIsaBonus: bonus,
});

const pageOf = (planArgs = argsOf()) =>
  selectRetirementPage({ planArgs, accountDetails: [], formatPounds: pounds });

const scenarioOf = (planArgs = argsOf()) => {
  const page = pageOf(planArgs);
  return selectRetirementScenario({
    page,
    planArgs,
    values: page.scenarioSeed,
    isModified: false,
    contributionEdited: false,
    now: NOW,
    formatPounds: pounds,
  });
};

const notesOf = (planArgs = argsOf()) => scenarioOf(planArgs).drawer?.lifetimeIsaNotes;

const ACCESS =
  "Money can be taken out of a Lifetime ISA without a charge from age 60. This estimate assumes nothing is taken out before then, and that today's rules stay as they are, with the £4,000 limit rising with prices.";

describe("the page with a Lifetime ISA", () => {
  it("says when it is counted from and what it pays then", () => {
    expect(pageOf().lifetimeIsaLine).toBe(
      "Your Lifetime ISA is counted from age 60, when money can be taken out without a charge. From your Lifetime ISA: estimate ~£1,670 a year from age 60.",
    );
    expect(scenarioOf().note).toContain(
      " Lifetime ISA counted from age 60: estimate ~£1,670 a year.",
    );
    expect(scenarioOf().drawer?.caseIncomeHeading).toBe("Yearly income after tax from age 55");
  });

  it("says when the plan ends first", () => {
    const args = argsOf({ planToAge: 60 });
    expect(pageOf(args).lifetimeIsaLine).toBe(
      "Your Lifetime ISA is counted from age 60. This plan ends by then, so it includes no income from it.",
    );
    expect(scenarioOf(args).note).toContain(
      " This plan ends by age 60, so no Lifetime ISA income is included.",
    );
  });

  it("names the age its savings figure is for only when that figure differs by year", () => {
    const subtextOf = (args = argsOf()) =>
      pageOf(args).strip?.find((card) => card.key === "isa-savings");
    const withStatePension = argsOf({
      statePensionAge: 67,
      statePensionAnnualForecastGbp: 12_000,
    });
    expect(subtextOf(withStatePension)).toMatchObject({
      value: "~£1,670",
      subtext: "A year from age 67, if investments grow 5% a year",
    });
    // With no State Pension, or with income tax refused, it still waits for the Lifetime ISA at 60.
    const scotland = { ...withStatePension, taxRegion: "SCOTLAND", now: new Date("2027-05-01") };
    for (const args of [argsOf(), scotland]) {
      expect(subtextOf(args)).toMatchObject({
        subtext: "A year from age 60, if investments grow 5% a year",
      });
      expect(subtextOf(args)?.value).not.toBe("£0");
    }
    expect(subtextOf(argsOf({ planToAge: 60 }))?.subtext).toBe(
      "A year, if investments grow 5% a year",
    );
    expect(subtextOf(argsOf({ retirementAge: 65 }))).toMatchObject({
      value: "~£2,000",
      subtext: "A year, if investments grow 5% a year",
    });
  });

  it("says what is counted as paid in, with the bonus and without", () => {
    const until = "Payments into your Lifetime ISA are counted until the year you turn 50.";
    expect(notesOf()).toEqual([
      `${until} A 25% government bonus is added to them, and counts as paid in.`,
      ACCESS,
    ]);
    expect(notesOf(argsOf({}, { bonus: false }))).toEqual([
      `${until} The government bonus is not counted.`,
      ACCESS,
    ]);
    expect(notesOf(argsOf({}, { monthly: 400 }))).toContain(
      "You can pay up to £4,000 a tax year into a Lifetime ISA. This estimate counts £4,000 a year of the £4,800 a year entered.",
    );
    // £333.34 a month is £4,000.08 a year: the same whole pounds as the limit.
    expect(notesOf(argsOf({}, { monthly: 333.34 }))).toHaveLength(2);
    // Aged 52: nothing is counted, so nothing is said about a bonus or the limit.
    expect(notesOf(argsOf({}, { birthYear: 1974, monthly: 400 }))).toEqual([
      "Payments into a Lifetime ISA stop at age 50, so yours are not counted.",
      ACCESS,
    ]);
    expect(notesOf(argsOf({ retirementAge: 40 }))?.[0]).toBe(
      "You retire this year in this plan, so payments into your Lifetime ISA are not counted.",
    );
    expect(notesOf(argsOf({ retirementAge: 45 }))?.[0]).toBe(
      "Payments into your Lifetime ISA are counted until you retire. A 25% government bonus is added to them, and counts as paid in.",
    );
    expect(notesOf(argsOf({}, { monthly: 0 }))).toEqual([ACCESS]);
  });

  it("offers the choice to leave it out, even once it is left out", () => {
    const note =
      "A Lifetime ISA can also be used for a first home. You choose here whether it counts.";
    expect(pageOf().lifetimeIsaAccountNote).toBe(note);
    expect(pageOf(argsOf({ excludedAccountIds: ["isa"] })).lifetimeIsaAccountNote).toBe(note);
  });

  it("does not say a Lifetime ISA is counted before pensions join", () => {
    const base = argsOf();
    const pension = { id: "p", name: "Pension", type: "Pension", balance: 50_000 };
    const line = pageOf({ ...base, accounts: [...base.accounts, pension] }).pensionAccessLine;
    expect(line).toContain(
      "Before then, this estimate counts your savings and investments other than your Lifetime ISA.",
    );
  });

  it("says nothing for any other savings account", () => {
    const args = argsOf({}, { accountSubtype: "cash_isa" });
    expect(pageOf(args)).toMatchObject({ lifetimeIsaLine: null, lifetimeIsaAccountNote: null });
    expect(notesOf(args)).toEqual([]);
  });
});
