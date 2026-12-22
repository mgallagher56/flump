import type { ParentalLeaveMonth, ParentalLeavePlan } from "@flump/finance-engine/pay";
import { UK_LEAVE_TYPE_IDS } from "@flump/finance-engine/pay";
import { describe, expect, it } from "vite-plus/test";
import {
  beforeLeaveFigure,
  beforeLeaveLabel,
  LEAVE_ASSUMPTIONS,
  LEAVE_TYPE_NAME,
  leaveAnnouncement,
  leaveGuideLabel,
  leaveMonthDetail,
  leaveMonthName,
  leaveNote,
  leaveSummary,
  leaveTotals,
  PARENTAL_LEAVE,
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

describe("the parental leave words", () => {
  it("names every kind of leave in the engine's rules", () => {
    expect(Object.keys(LEAVE_TYPE_NAME)).toEqual([...UK_LEAVE_TYPE_IDS]);
    expect(leaveGuideLabel("paternity")).toBe("Paternity leave on GOV.UK: who can get it");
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
    expect(weeksHint(2, 2)).toBe("Up to 2 weeks, all paid.");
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
    expect(leaveNote({ code: "engine", text: "As the engine says." })).toBe("As the engine says.");
  });

  it("summarises and announces a shortfall, none, and no plan", () => {
    const same = { ...plan, weeksOff: 1, totals: { ...plan.totals, shortfall: 0 } };
    expect(leaveSummary(plan)).toBe(
      "Your illustration: an estimated £2,630 less than usual over 39 weeks of leave.",
    );
    expect(leaveSummary(same)).toBe("Your illustration: the same as usual over 1 week of leave.");
    expect(leaveAnnouncement(plan)).toBe("estimated £2,630 less than usual during leave");
    expect(leaveAnnouncement(same)).toBe("estimated £0 less than usual during leave");
    expect(leaveAnnouncement(null)).toBe("");
  });

  it("keeps every assumption to sentences of 25 words or fewer", () => {
    for (const line of LEAVE_ASSUMPTIONS) {
      for (const sentence of line.split(". ")) {
        expect(sentence.split(" ").length, sentence).toBeLessThanOrEqual(25);
      }
    }
  });
});
