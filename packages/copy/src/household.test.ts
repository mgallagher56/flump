import type { HouseholdRetirementMember } from "@flump/api-contract";
import { describe, expect, it } from "vite-plus/test";
import {
  addedByLine,
  HOUSEHOLD_CURRENCY,
  householdConversionLine,
  currentTargetLine,
  HOUSEHOLD_CASES,
  HOUSEHOLD_INCOME_COMPARISON,
  HOUSEHOLD_RETIREMENT,
  HOUSEHOLD_SHARING,
  memberAgeLine,
  memberIncomeBasisLine,
  memberIncomeUnavailableLine,
  memberName,
  targetDifferenceLine,
  yearlyPounds,
} from "./household.js";
import { HOUSEHOLD_SWITCH } from "./householdSwitch.js";

const you: HouseholdRetirementMember = {
  addedBy: "you",
  retirementAge: 65,
  alreadyRetired: false,
  includesStatePension: true,
  incomeUnavailable: null,
  yearlyIncomeAfterTaxGbp: null,
  statePensionYearlyGbp: null,
};
const other: HouseholdRetirementMember = { ...you, addedBy: "other" };

describe("household words", () => {
  it("names the switch and the three cases", () => {
    expect(HOUSEHOLD_SWITCH).toEqual({
      label: "Whose figures to show",
      me: "Me",
      household: "Household",
      opening: "Opening the household view",
      failed: "We could not open the household view. Check your connection and try again.",
      tryAgain: "Try again",
    });
    expect(HOUSEHOLD_CASES.map((c) => c.label)).toEqual(["Lower", "Middle", "Higher"]);
  });

  it("pins the words web shows", () => {
    expect(HOUSEHOLD_RETIREMENT.emptyDescriptionWeb).toBe(
      "Each person chooses whether to share their retirement estimate in Settings.",
    );
    expect(HOUSEHOLD_RETIREMENT.manageSharing).toBe("Manage what you share");
    expect(HOUSEHOLD_RETIREMENT.loadErrorWeb).toBe(
      "We could not load the household retirement view. Reload the page to try again.",
    );
    expect(HOUSEHOLD_RETIREMENT.sharedOnlyWeb).toBe(
      "Only estimates shared in Settings appear here.",
    );
    expect(HOUSEHOLD_SHARING.label).toBe("Share my retirement estimate");
    expect(HOUSEHOLD_SHARING.hintWeb).toBe(
      "Shows your retirement age while it is ahead, your estimated yearly income after tax and your State Pension. The other person may be able to work out roughly how old you are from your retirement age. Never your accounts or budget.",
    );
    expect(HOUSEHOLD_SHARING.hint).toBe(
      "Shows your retirement age while it is ahead, your estimated yearly income after tax and your State Pension. The other person may be able to work out roughly how old you are from your retirement age. Never your accounts or budget. Figures only, never the details you entered. You can stop sharing at any time.",
    );
  });

  it("pins the income comparison switch, with what the other member can learn", () => {
    expect(HOUSEHOLD_INCOME_COMPARISON).toEqual({
      label: "Compare my income for the Child Benefit charge",
      hintWeb:
        "Flump tells each of you only who has the higher income, checked at most once every 30 days. The other member can tell whether your income is higher or lower than theirs. Over many months, they could narrow yours down by changing their own saved salary. No amounts are shown.",
      hint: "Compares your income with the other member of your household, using the pay details each of you has saved, never the figures you try in this calculator. Nothing is compared until you have both switched this on. Flump tells each of you only who has the higher income, checked at most once every 30 days. The other member can tell whether your income is higher or lower than theirs. Over many months, they could narrow yours down by changing their own saved salary. No amounts are shown. You can switch this off at any time.",
    });
  });

  it("pins the view's headings, notes and buttons", () => {
    const r = HOUSEHOLD_RETIREMENT;
    expect([
      r.noticeLead,
      r.emptyTitle,
      r.estimatesTitle,
      r.estimatesDescription,
      r.statePension,
      r.notIncluded,
      r.aYear,
      r.perPersonTaxNote,
      r.laterRetirementNote,
      r.combinedTitle,
      r.combinedDescription,
      r.comparedWithTarget,
      r.combinedUnavailable,
      r.targetTitle,
      r.targetDescription,
      r.targetLabel,
      r.targetInvalid,
      r.saveTarget,
      r.clearTarget,
      r.targetSaved,
      r.targetCleared,
    ]).toEqual([
      "Unverified estimate.",
      "No shared retirement estimates yet",
      "Shared estimates",
      "Estimated yearly income after tax in today's prices, shown per person.",
      "State Pension (before tax)",
      "Not included",
      "a year",
      "State Pension and income tax are worked out per person, not on a combined income.",
      "You retire in different years. The combined figure starts from the later retirement age.",
      "Combined estimate",
      "Estimate of yearly income after tax in today's prices, once everyone shown has retired.",
      "Compared with target",
      "A combined figure could not be worked out from these estimates.",
      "Household target",
      "A shared yearly spending target after tax, in today's prices. Either member can set or clear it.",
      "Yearly target after tax, in pounds",
      "Enter a yearly target of £0 or more.",
      "Save target",
      "Clear target",
      "Household target saved.",
      "Household target cleared.",
    ]);
  });

  it("names each member and their age", () => {
    expect(memberName("you", "Sam")).toBe("You");
    expect(memberName("other", "Sam")).toBe("Sam");
    expect(memberName("other", null)).toBe("The other person");
    expect(memberAgeLine(you)).toBe("Retires at 65");
    expect(memberAgeLine({ ...you, alreadyRetired: true })).toBe("Already retired");
    expect(memberAgeLine({ ...you, retirementAge: null })).toBe("Already retired");
  });

  it("says what an income is", () => {
    expect(memberIncomeBasisLine(you, true)).toBe(
      "Yearly income after tax from your retirement. Includes your State Pension.",
    );
    expect(memberIncomeBasisLine({ ...other, includesStatePension: false }, false)).toBe(
      "Yearly income after tax once both of you have retired. Does not include their State Pension.",
    );
    expect(memberIncomeBasisLine(other, true)).toBe(
      "Yearly income after tax from their retirement. Includes their State Pension.",
    );
  });

  it("says why an income is not shown", () => {
    const tax = "taxNotWorkedOut" as const;
    const ended = "planEnded" as const;
    expect(memberIncomeUnavailableLine({ ...you, incomeUnavailable: tax }, false)).toBe(
      "Your income after tax could not be worked out, for example because Scottish income tax rates are not covered yet.",
    );
    expect(memberIncomeUnavailableLine({ ...other, incomeUnavailable: tax }, false)).toBe(
      "Their income after tax could not be worked out for this plan.",
    );
    expect(memberIncomeUnavailableLine({ ...you, incomeUnavailable: ended }, true)).toBe(
      "Your plan has ended by your retirement.",
    );
    expect(memberIncomeUnavailableLine({ ...other, incomeUnavailable: ended }, true)).toBe(
      "Their plan has ended by their retirement.",
    );
    expect(memberIncomeUnavailableLine({ ...you, incomeUnavailable: ended }, false)).toBe(
      "Your plan has ended by the time both of you have retired.",
    );
    expect(memberIncomeUnavailableLine({ ...other, incomeUnavailable: ended }, false)).toBe(
      "Their plan has ended by the time both of you have retired.",
    );
  });

  it("writes amounts and the target lines", () => {
    expect(yearlyPounds(18_500)).toBe("£18,500 a year");
    expect(targetDifferenceLine(1500)).toBe("£1,500 above target");
    expect(targetDifferenceLine(-5300)).toBe("£5,300 below target");
    expect(targetDifferenceLine(0)).toBe("Matches target");
    expect(currentTargetLine(40_000)).toBe("Current target: £40,000 a year");
    expect(currentTargetLine(null)).toBe("Current target: Not set");
  });

  it("names the other person in each two-currency line, or says 'the other person'", () => {
    for (const line of [
      HOUSEHOLD_CURRENCY.settingsDescription,
      HOUSEHOLD_CURRENCY.ukOnlyDescription,
      HOUSEHOLD_CURRENCY.budgetDescription,
    ]) {
      expect(line("Sam")).toMatch(/^You and Sam /);
      expect(line(null)).toMatch(/^You and the other person /);
    }
  });

  it("says a converted figure is approximate, with the rate and its day", () => {
    expect(
      householdConversionLine({
        currency: "GBP",
        rateDate: "2026-12-22",
        rates: [{ currency: "EUR", rate: 0.8704 }],
      }),
    ).toBe("Converted amounts are approximate. €1 is £0.8704, the rate for 22 Dec 2026.");
  });

  it("names every rate used when there are several", () => {
    expect(
      householdConversionLine({
        currency: "EUR",
        rateDate: "2026-12-22",
        rates: [
          { currency: "GBP", rate: 1.15 },
          { currency: "USD", rate: 0.9 },
        ],
      }),
    ).toBe(
      "Converted amounts are approximate. £1 is €1.15, US$1 is €0.90, the rates for 22 Dec 2026.",
    );
  });

  it("names who added a line", () => {
    expect(addedByLine("you", "Sam")).toBe("Added by you");
    expect(addedByLine("other", "Sam")).toBe("Added by Sam");
    expect(addedByLine("other", null)).toBe("Added by the other person");
  });
});
