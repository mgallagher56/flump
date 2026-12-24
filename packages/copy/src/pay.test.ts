import { describe, expect, it } from "vite-plus/test";
import {
  contributionUnitItems,
  formatPlans,
  hourlyPayHint,
  hoursLogSummary,
  hoursOverProblem,
  hoursText,
  missingFactsPrompt,
  noSalaryForMonthly,
  PAY_DAY_AVERAGE_NOTE,
  payDayLine,
  payDayNote,
  pensionContributionLabel,
  removeHoursLabel,
  removeHoursTitle,
  salaryPerPayDay,
  taxEstimateNote,
  zoneAnnouncement,
  zoneSummaryModified,
  yourPensionContributionLabel,
  zoneSummarySaved,
} from "./pay.js";

describe("the Income page's words", () => {
  it("asks for the missing facts and labels the pension field", () => {
    expect(missingFactsPrompt("employment type and pension method")).toBe(
      "Add your employment type and pension method to see an estimate of your take-home pay.",
    );
    expect(pensionContributionLabel("£ a month")).toBe("Your contribution (£ a month)");
    expect(yourPensionContributionLabel("percent")).toBe("Your pension contribution (% of salary)");
    expect(yourPensionContributionLabel("monthly")).toBe("Your pension contribution (£ a month)");
    expect(noSalaryForMonthly()).toBe("Add your salary to enter pounds a month.");
    expect(contributionUnitItems()).toEqual([
      { value: "percent", label: "% of salary" },
      { value: "monthly", label: "£ a month" },
    ]);
  });

  it("states the estimate's year", () => {
    expect(taxEstimateNote("2026/27")).toBe(
      "Estimate for 2026/27, based on the figures you entered",
    );
  });

  it("summarises a saved salary, a rise and a fall", () => {
    expect(zoneSummarySaved(32_000)).toBe(
      "Starting from your saved salary of £32,000 a year and your take-home pay above.",
    );
    expect(zoneSummaryModified(10_000, 566)).toBe(
      "Your illustration: a £10,000 pay rise adds an estimated £566 a month to your take-home pay.",
    );
    expect(zoneSummaryModified(-5000, -284)).toBe(
      "Your illustration: £5,000 less pay a year takes an estimated £284 a month off your take-home pay.",
    );
  });

  it("announces more, less and no change", () => {
    expect(zoneAnnouncement(283)).toBe("estimated change in take-home pay: £283 a month more");
    expect(zoneAnnouncement(-284)).toBe("estimated change in take-home pay: £284 a month less");
    expect(zoneAnnouncement(0)).toBe("estimated change in take-home pay: £0 a month");
  });

  it("words one pay day", () => {
    expect(salaryPerPayDay(1000, "weekly")).toBe("£1,000 a week before tax");
    expect(payDayLine({ frequency: "fortnightly", payDays: 26, takeHome: 850 })).toBe(
      "Each pay day: about £850 take-home every 2 weeks.",
    );
    expect(salaryPerPayDay(1000, "twice-monthly")).toBe("£1,000 twice a month before tax");
  });

  it("says a month is an average only when some months have an extra pay day", () => {
    expect(payDayNote({ frequency: "fortnightly" })).toBe(PAY_DAY_AVERAGE_NOTE);
    expect(payDayNote({ frequency: "twice-monthly" })).toBeNull();
  });

  it("explains hourly pay, monthly or not, usual or logged", () => {
    expect(hourlyPayHint(19_500, 750, "fortnightly")).toBe(
      "£19,500 a year before tax, with these hours every week of the year, paid holiday included. That is £750 every 2 weeks.",
    );
    expect(hourlyPayHint(19_500, 1625, "monthly")).toBe(
      "£19,500 a year before tax, with these hours every week of the year, paid holiday included.",
    );
    expect(hourlyPayHint(19_500, 1625, "monthly", true)).toBe(
      "£19,500 a year before tax, with the average hours you logged every week of the year, paid holiday included.",
    );
  });

  it("joins several student loan plans", () => {
    expect(formatPlans(["PLAN_1", "POSTGRAD"])).toBe("Plan 1 and Postgraduate loan");
  });

  it("words the hours log", () => {
    expect(hoursText(1)).toBe("1 hour");
    expect(hoursText(7.5)).toBe("7.5 hours");
    expect(hoursLogSummary(30.25, 20)).toBe(
      "Your pay is worked out from 30.25 hours a week, the average of the hours you logged.",
    );
    expect(hoursLogSummary(null, 1)).toBe(
      "Your pay is worked out from your usual 1 hour a week until you log some hours.",
    );
    expect(hoursLogSummary(null, null)).toBe("Log your hours to see your pay.");
    expect(hoursOverProblem(720)).toBe("Enter hours worked between 0 and 720.");
    expect(removeHoursLabel("November 2026")).toBe("Remove hours for November 2026");
    expect(removeHoursTitle("November 2026")).toBe("Remove hours for November 2026?");
  });
});
