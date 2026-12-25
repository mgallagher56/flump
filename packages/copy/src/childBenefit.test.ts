import { selectChildBenefit } from "@flump/finance-engine";
import type { ChildBenefitEstimate, ChildBenefitRules } from "@flump/finance-engine/pay";
import { describe, expect, it } from "vite-plus/test";
import {
  CHILD_BENEFIT,
  CHILD_BENEFIT_TOOL,
  CHILD_BENEFIT_TOOL_CHILDREN,
  childBenefitAnnouncement,
  childBenefitRows,
  childBenefitSummary,
  childBenefitToolAnnouncement,
  childBenefitWorking,
  CHILDREN_OPTIONS,
  planBenefitWorking,
} from "./childBenefit.js";

/** 2026/27, typed from GOV.UK's rates. */
const RULES: ChildBenefitRules = {
  eldestWeekly: 27.05,
  otherWeekly: 17.9,
  chargeStartsAbove: 60_000,
  chargeStep: 200,
  fullChargeFrom: 80_000,
};

const estimate = (higherIncome: number | null, children = 2): ChildBenefitEstimate => {
  const worked = selectChildBenefit({ children, higherIncome, taxYear: "2026/27" });
  if (!worked) {
    throw new Error("no children");
  }
  return worked;
};

describe("the Child Benefit section's words", () => {
  it("offers None, then 1 to 12", () => {
    expect(CHILDREN_OPTIONS).toHaveLength(13);
    expect(CHILDREN_OPTIONS[0]).toEqual({ value: "0", label: "None" });
    expect(CHILDREN_OPTIONS[1]).toEqual({ value: "1", label: "1" });
    expect(CHILDREN_OPTIONS.at(-1)).toEqual({ value: "12", label: "12" });
  });

  it("names the saved number, singular and plural", () => {
    expect(childBenefitSummary(1)).toBe("Saved for 1 child");
    expect(childBenefitSummary(3)).toBe("Saved for 3 children");
  });

  it("lists what it pays, the charge and what is left at £70,000", () => {
    // £44.95 x 53 = £2,382.35; 50% of £2,382 is £1,191, £99.25 a month; £1,191.35 is left.
    expect(childBenefitRows(estimate(70_000), RULES)).toEqual([
      {
        id: "benefit",
        label: "Child Benefit a year",
        figure: "£2,382",
        amount: 2382.35,
        note: "£44.95 a week for 53 weeks",
        total: false,
      },
      {
        id: "charge",
        label: "Child Benefit charge a year",
        figure: "£1,191",
        amount: 1191,
        note: "50% of Child Benefit, about £99 a month",
        total: false,
      },
      {
        id: "left",
        label: "Left after the charge each year",
        figure: "£1,191",
        amount: 1191.35,
        total: true,
      },
    ]);
  });

  it("says None where there is no charge, with no row for what is left", () => {
    const rows = childBenefitRows(estimate(60_000), RULES);
    expect(rows.map((row) => row.id)).toEqual(["benefit", "charge"]);
    expect(rows[1]).toMatchObject({
      figure: "None",
      amount: null,
      note: "1% for each full £200 of income over £60,000",
    });
  });

  it("leaves the charge out until an income is given", () => {
    expect(childBenefitRows(estimate(null), RULES).map((row) => row.id)).toEqual(["benefit"]);
  });

  it("reads out the result with, without and before the charge", () => {
    expect(childBenefitAnnouncement(estimate(70_000))).toBe(
      "Child Benefit for 2 children: £2,382 a year. Charge: £1,191 a year.",
    );
    // £27.05 x 53 = £1,433.65.
    expect(childBenefitAnnouncement(estimate(30_000, 1))).toBe(
      "Child Benefit for 1 child: £1,434 a year. No charge.",
    );
    expect(childBenefitAnnouncement(estimate(null))).toBe(
      "Child Benefit for 2 children: £2,382 a year.",
    );
  });

  it("the public calculator also reads out what is missing with no income", () => {
    expect(childBenefitToolAnnouncement(estimate(null))).toBe(
      "Child Benefit for 2 children: £2,382 a year. Add the higher income to see whether there is a charge.",
    );
    expect(childBenefitToolAnnouncement(estimate(70_000))).toBe(
      childBenefitAnnouncement(estimate(70_000)),
    );
  });

  it("explains the year's rates, the charge and who pays it, from the rules it is given", () => {
    const lines = childBenefitWorking({ taxYear: "2026/27", weeks: 53 }, RULES);
    expect(lines[0]).toBe(
      "From 6 April 2026 to 5 April 2027 the rates are £27.05 a week for the eldest or only child and £17.90 for each other child.",
    );
    expect(lines[1]).toBe(
      "Each week that starts on a Monday in the tax year counts: 53 this tax year.",
    );
    expect(lines[2]).toBe(
      "The High Income Child Benefit Charge is 1% of Child Benefit for each full £200 of income over £60,000. From £80,000 it is all of it.",
    );
    // Both sides of the rule: no charge, and no Child Benefit either.
    expect(lines).toContain(
      "A person can claim and choose not to be paid. There is then no Child Benefit and no charge, and any National Insurance credits still count.",
    );
  });

  it("leaves take-home pay and Self Assessment out of the public calculator's working only", () => {
    const facts = { taxYear: "2026/27", weeks: 53 } as const;
    const income = childBenefitWorking(facts, RULES);
    const calculator = childBenefitWorking(facts, RULES, "calculator");
    expect(calculator).toHaveLength(income.length);
    expect(income.filter((line, i) => line !== calculator[i])).toEqual([
      "The charge is paid through PAYE or Self Assessment. Flump does not take it off your take-home pay or add it to your Self Assessment estimate.",
    ]);
    expect(calculator).toContain("The charge is paid through PAYE or Self Assessment.");
  });

  it("offers the public calculator 1 to 12, with no None", () => {
    expect(CHILD_BENEFIT_TOOL_CHILDREN.map((option) => option.value)).toEqual(
      Array.from({ length: 12 }, (_, i) => String(i + 1)),
    );
  });

  it("never tells the person to claim, or what to do about the charge", () => {
    const words = [
      ...Object.values(CHILD_BENEFIT),
      ...Object.values(CHILD_BENEFIT_TOOL),
      ...childBenefitWorking({ taxYear: "2026/27", weeks: 53 }, RULES),
    ].join(" ");
    expect(words).not.toMatch(/you should|you qualify|you are eligible|entitled|avoid the charge/i);
  });

  it("gives a plan each tax year's rate and weeks, and the shared rules once", () => {
    const years = [
      { taxYear: "2026/27", weeks: 53 },
      { taxYear: "2027/28", weeks: 52 },
    ] as const;
    const one = childBenefitWorking(years[0], RULES);
    const lines = planBenefitWorking(years, () => RULES);
    expect(lines).toHaveLength(one.length + 2);
    expect(lines.filter((line) => /weeks?.*counts|counts: 5[23]/.test(line))).toHaveLength(2);
    expect(new Set(lines).size).toBe(lines.length);
  });
});
