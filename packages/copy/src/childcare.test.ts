import {
  childcareTool,
  CHILDCARE_EXAMPLE,
  CHILDCARE_NATIONS,
} from "@flump/finance-engine/calculators";
import type { ChildcareToolInput } from "@flump/finance-engine/calculators";
import { describe, expect, it } from "vite-plus/test";
import {
  childcareAnnouncement,
  childcareBudgetNote,
  childcareFundedConditions,
  childcareFundedHint,
  childcareHoursLine,
  childcareMonthCaption,
  childcareNiSubsidyAtLimit,
  childcareNiSubsidyConditions,
  childcareRulesOutOfDate,
  childcareSteps,
  childcareTaxFreeAtLimit,
  childcareTaxFreeConditions,
} from "./childcare.js";

const { rules } = childcareTool(CHILDCARE_EXAMPLE, new Date("2026-12-22T12:00:00Z")).context;

const stepsFor = (change: Partial<ChildcareToolInput>, higherLimit = false) =>
  childcareSteps(
    childcareTool(
      { ...CHILDCARE_EXAMPLE, higherLimit, ...change },
      new Date("2026-12-22T12:00:00Z"),
    ),
    higherLimit,
  ).map(({ id, figure, note }) => [id, figure, note]);

describe("childcare calculator words", () => {
  it("puts each nation's own hours beside the field", () => {
    expect(childcareFundedHint("england", rules)).toBe(
      "Up to 1,140 for working parents, or 570 for every child aged 3 or 4.",
    );
    expect(childcareFundedHint("scotland", rules)).toBe(
      "Up to 1,140 for children aged 3 to 5 who have not started school.",
    );
    expect(childcareFundedHint("wales", rules)).toBe(
      "Up to 1,440 for working parents of children aged 3 and 4. This includes nursery education.",
    );
    expect(childcareFundedHint("northernIreland", rules)).toBe(
      "About 855 for a full-time pre-school place, or 475 for part-time.",
    );
  });

  it("writes the limits from the engine's rules", () => {
    expect(childcareTaxFreeConditions(rules)).toEqual(
      expect.arrayContaining([
        "The government pays 20% of the bill, up to £500 every 3 months for each child.",
        "The limit is £1,000 every 3 months for a disabled child.",
        "Neither parent can expect adjusted net income over £100,000 in the tax year.",
      ]),
    );
    expect(childcareNiSubsidyConditions(rules).slice(0, 2)).toEqual([
      "The provider takes 15% off the bill, up to £203 a month for each child.",
      "The limit is £406 a month for a child who gets the higher Tax-Free Childcare limit.",
    ]);
    expect(childcareTaxFreeAtLimit(500)).toBe(
      "Tax-Free Childcare is at its limit of £500 every 3 months.",
    );
    expect(childcareNiSubsidyAtLimit(203)).toBe(
      "The Northern Ireland subsidy is at its limit of £203 a month.",
    );
  });

  it("states conditions as facts, never that the reader qualifies", () => {
    const words = [
      ...CHILDCARE_NATIONS.flatMap((nation) => childcareFundedConditions(nation)),
      ...childcareTaxFreeConditions(rules),
      ...childcareNiSubsidyConditions(rules),
    ];
    expect(words.length).toBeGreaterThan(15);
    for (const line of words) {
      expect(line).not.toMatch(/\byou(r|'re)?\b|should|eligible|qualify/i);
    }
  });

  it("lists the steps with pence in every row when one has them, and leaves out a support not used", () => {
    // 1,140 x £7 = £7,980; £6,020 left, less 20%.
    expect(stepsFor({})).toEqual([
      ["full", "£14,000", null],
      ["funded", "£7,980", null],
      ["taxFree", "£1,204", null],
      ["cost", "£4,816", null],
    ]);
    expect(stepsFor({ includeTaxFree: false }).map(([id]) => id)).toEqual([
      "full",
      "funded",
      "cost",
    ]);
    // Northern Ireland, no funded hours, £14,000: 15% is £2,100 (under £203 x 12 = £2,436), then
    // 20% of £11,900 is £2,380, held at £500 x 4.
    expect(stepsFor({ nation: "northernIreland", fundedHoursPerYear: 0 })).toEqual([
      ["full", "£14,000", null],
      ["funded", "£0", null],
      ["niSubsidy", "£2,100", null],
      ["taxFree", "£2,000", childcareTaxFreeAtLimit(500)],
      ["cost", "£9,900", null],
    ]);
    // At £20 an hour the bill is £40,000: 15% is £6,000, held at £406 x 12 = £4,872. 20% of
    // £35,128 is £7,025.60, held at £1,000 x 4.
    expect(
      stepsFor({ nation: "northernIreland", fundedHoursPerYear: 0, hourlyRate: 20 }, true),
    ).toEqual([
      ["full", "£40,000", null],
      ["funded", "£0", null],
      ["niSubsidy", "£4,872", childcareNiSubsidyAtLimit(406)],
      ["taxFree", "£4,000", childcareTaxFreeAtLimit(1000)],
      ["cost", "£31,128", null],
    ]);
  });

  it("captions the month by what was entered", () => {
    expect(childcareMonthCaption("cost")).toBe("For one child, spread evenly over the year.");
    expect(childcareMonthCaption("fullyFunded")).toBe("Funded hours cover all the hours entered.");
    expect(childcareMonthCaption("nothingEntered")).toBe(
      "Enter hours, weeks and a cost an hour to see an estimate.",
    );
  });

  it("says the hours funded, the estimate and rules that are out of date", () => {
    expect(childcareHoursLine({ fundedHoursUsed: 1140, hoursPerYear: 2002.5 })).toBe(
      "1,140 of 2,002.5 hours a year are funded.",
    );
    expect(childcareAnnouncement({ monthlyCost: 0, outcome: "nothingEntered" })).toBe(
      "Enter hours, weeks and a cost an hour to see an estimate.",
    );
    expect(childcareAnnouncement({ monthlyCost: 0, outcome: "fullyFunded" })).toBe(
      "Illustration: estimated childcare cost £0 a month. Funded hours cover all the hours entered.",
    );
    expect(childcareAnnouncement({ monthlyCost: 401.33, outcome: "cost" })).toBe(
      "Illustration: estimated childcare cost £401 a month",
    );
    expect(childcareRulesOutOfDate("2026/27", "2027/28")).toBe(
      "This uses the 2026/27 rules. The 2027/28 rules are not in Flump yet, so the estimate may be out of date.",
    );
  });

  it("says on the budget form what is there already, only when there is some", () => {
    expect(childcareBudgetNote(0)).toBe(
      "This is the calculator's estimate for one child. Change it to what is paid, then save.",
    );
    expect(childcareBudgetNote(300)).toBe(
      "This is the calculator's estimate for one child. Change it to what is paid, then save. Your budget already has £300 a month for childcare. Saving adds another entry.",
    );
  });
});
