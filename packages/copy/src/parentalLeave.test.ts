import type { ParentalLeaveMonth, ParentalLeavePlan } from "@flump/finance-engine/pay";
import { UK_LEAVE_TYPE_IDS, UK_LEAVE_TYPES } from "@flump/finance-engine/pay";
import { describe, expect, it } from "vite-plus/test";
import {
  beforeLeaveFigure,
  beforeLeaveLabel,
  LEAVE_ASSUMPTIONS,
  LEAVE_TYPE_NAME,
  leaveAnnouncement,
  leaveGuideLabel,
  leaveHeadline,
  leaveMonthDetail,
  leaveMonthName,
  leaveMonthsHeading,
  leaveNote,
  leavePrompt,
  leaveSummary,
  leaveTotals,
  PARENTAL_LEAVE,
  weeksError,
  weeksHint,
} from "./parentalLeave.js";

const month: ParentalLeaveMonth = {
  month: "2027-03",
  daysInMonth: 31,
  daysOnLeave: 31,
  unpaidDays: 0,
  payBeforeTax: 861,
  pay: 898,
  usualPay: 2213,
  shortfall: 1315,
  taxBack: 37,
};

const plan: ParentalLeavePlan = {
  basis: "take-home",
  weeksOff: 39,
  months: [month, month],
  totals: { pay: 1796, usualPay: 4426, shortfall: 2630 },
  monthsWithNoPay: 0,
  monthsBefore: 2,
  shortfallPerMonthBefore: 1315,
  notes: [],
};

/** Everywhere the whole of the leave is compared with usual pay. */
const said = (p: ParentalLeavePlan) => [
  leaveHeadline(p),
  leaveSummary(p),
  leaveAnnouncement(p, { weeksOff: 39 }, false),
];

describe("the parental leave words", () => {
  it("names every kind of leave in the engine's rules", () => {
    expect(Object.keys(LEAVE_TYPE_NAME)).toEqual([...UK_LEAVE_TYPE_IDS]);
    expect(leaveGuideLabel("paternity")).toBe("Paternity leave on GOV.UK: who can get it");
    expect(UK_LEAVE_TYPE_IDS.map((id) => UK_LEAVE_TYPES[id].eligibility)).toEqual([
      "https://www.gov.uk/maternity-pay-leave/eligibility",
      "https://www.gov.uk/adoption-pay-leave/eligibility",
      "https://www.gov.uk/shared-parental-leave-and-pay",
      "https://www.gov.uk/paternity-pay-leave/eligibility",
      "https://www.gov.uk/maternity-allowance/eligibility",
    ]);
    expect(leaveMonthName("2027-03")).toBe("March 2027");
  });

  it("labels the employer's two runs apart", () => {
    expect([PARENTAL_LEAVE.runWeeks(1), PARENTAL_LEAVE.runWeeks(2)]).toEqual([
      "First weeks at a higher rate",
      "Weeks after that",
    ]);
    expect([PARENTAL_LEAVE.runPercent(1), PARENTAL_LEAVE.runPercent(2)]).toEqual([
      "Share of usual pay for those weeks",
      "Share of usual pay after that",
    ]);
  });

  it("says how many weeks there are and how many are paid", () => {
    expect(weeksHint(39, 52)).toBe("Up to 52. Up to 39 are paid.");
    expect(weeksHint(2, 2)).toBe("Up to 2 weeks. All are paid.");
    expect(weeksError(52)).toBe("Enter a whole number up to 52.");
  });

  it("puts the totals and the months before leave into words", () => {
    expect(leaveTotals(plan)).toBe(
      "Estimated take-home pay is £1,796 over 2 months. Usually it is £4,426.",
    );
    expect(leaveTotals({ ...plan, basis: "before-tax", months: [month] })).toBe(
      "Estimated pay before tax is £1,796 over 1 month. Usually it is £4,426.",
    );
    expect(beforeLeaveLabel(2)).toBe("Spread over the 2 months before leave");
    expect(beforeLeaveLabel(1)).toBe("In the 1 month before leave");
    expect(beforeLeaveFigure(1315)).toBe("£1,315 a month");
  });

  it("describes a month below, at and above usual, with tax back and unpaid days", () => {
    expect(leaveMonthDetail(month)).toBe("£1,315 less than usual, includes £37 of tax paid back");
    expect(leaveMonthDetail({ ...month, shortfall: 0, taxBack: 0 })).toBe("Same as usual");
    expect(leaveMonthDetail({ ...month, shortfall: -5, taxBack: 0, unpaidDays: 1 })).toBe(
      "£5 more than usual, 1 day with no pay",
    );
    expect(leaveMonthDetail({ ...month, taxBack: 0, unpaidDays: 31 })).toBe(
      "£1,315 less than usual, no pay this month",
    );
  });

  it("puts each note into words", () => {
    expect(leaveNote({ code: "proposedRate", taxYear: "2027/28", weekly: 201.11 })).toBe(
      "From April 2027 this uses the proposed rate of £201.11 a week, which is not yet law.",
    );
    expect(leaveNote({ code: "latestLeaveRateUsed", taxYear: "2027/28" })).toBe(
      "Later statutory rates are not published yet, so the 2027/28 rate is used.",
    );
    expect(leaveNote({ code: "latestTaxRatesUsed", taxYear: "2027/28" })).toBe(
      "Later tax rates are not published yet, so the 2027/28 rates are used.",
    );
    expect(leaveNote({ code: "beforeTax", taxYear: "2027/28" })).toBe(
      "Scottish Income Tax rates for 2027/28 are not published yet, so every month is shown before tax, usual pay included.",
    );
    expect(leaveNote({ code: "engine", text: "As the engine says." })).toBe("As the engine says.");
  });

  it("says whether leave brings in less than usual, the same or more, wherever it is said", () => {
    const of = (shortfall: number) => ({ ...plan, totals: { ...plan.totals, shortfall } });
    expect(said(plan)).toEqual([
      { label: "Less than usual during leave", amount: 2630 },
      "Your illustration: an estimated £2,630 less than usual over 39 weeks of leave.",
      "an estimated £2,630 less than usual during leave",
    ]);
    expect(said({ ...of(0), weeksOff: 1 })).toEqual([
      { label: "The same as usual during leave", amount: 0 },
      "Your illustration: the same as usual over 1 week of leave.",
      "the same as usual during leave",
    ]);
    expect(said(of(-1578))).toEqual([
      { label: "More than usual during leave", amount: 1578 },
      "Your illustration: an estimated £1,578 more than usual over 39 weeks of leave.",
      "an estimated £1,578 more than usual during leave",
    ]);
    expect(leaveSummary({ ...plan, basis: "before-tax" })).toBe(
      "Your illustration: an estimated £2,630 less than usual before tax over 39 weeks of leave.",
    );
  });

  it("names what the monthly amounts are", () => {
    expect(leaveMonthsHeading(plan)).toBe("Estimated take-home pay by month");
    expect(leaveMonthsHeading({ ...plan, basis: "before-tax" })).toBe(
      "Estimated pay before tax by month",
    );
  });

  it("adds aloud that the employer's pay is not all counted", () => {
    expect(leaveAnnouncement(plan, { weeksOff: 39 }, true)).toBe(
      "an estimated £2,630 less than usual during leave. Your employer's extra pay is not all counted yet. Enter both the weeks and the share of usual pay.",
    );
  });

  it("asks for the blank field, on screen and aloud", () => {
    expect(leavePrompt({ weeksOff: null })).toBe("Enter the weeks off to see an estimate.");
    expect(leavePrompt({ weeksOff: 39 })).toBe("Enter the weekly allowance to see an estimate.");
    expect(leaveAnnouncement(null, { weeksOff: null }, true)).toBe(
      "Enter the weeks off to see an estimate.",
    );
  });

  it("keeps every assumption to sentences of 25 words or fewer", () => {
    for (const line of LEAVE_ASSUMPTIONS) {
      for (const sentence of line.split(". ")) {
        expect(sentence.split(" ").length, sentence).toBeLessThanOrEqual(25);
      }
    }
  });
});
