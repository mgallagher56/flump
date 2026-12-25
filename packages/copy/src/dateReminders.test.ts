import { afterEach, describe, expect, it } from "vite-plus/test";
import { DATE_REMINDERS, dateReminderLine, dateReminderNotification } from "./dateReminders.js";
import { setDeviceNoun } from "./device.js";

afterEach(() => setDeviceNoun("phone"));

describe("date reminder notifications", () => {
  // Signed word for word by an independent fable-decider, 22 December 2026.
  it("names the kind of date and the date", () => {
    expect(dateReminderNotification({ kind: "fixedRate", date: "2027-03-31" })).toEqual({
      title: "Fixed rate end date",
      body: "A fixed mortgage rate you saved in Flump ends on 31 March 2027.",
    });
    expect(dateReminderNotification({ kind: "zeroPercent", date: "2027-02-01" })).toEqual({
      title: "0% deal end date",
      body: "A 0% deal you saved in Flump ends on 1 February 2027.",
    });
    expect(
      dateReminderNotification({
        kind: "selfAssessment",
        date: "2027-01-31",
        payment: "january",
        taxYear: "2025/26",
      }),
    ).toEqual({
      title: "Self Assessment payment date",
      body: "Self Assessment tax for the 2025 to 2026 tax year is due by 31 January 2027, if you owe any. So is a first payment on account, if you make them.",
    });
    expect(
      dateReminderNotification({ kind: "selfAssessment", date: "2027-07-31", payment: "july" }),
    ).toEqual({
      title: "Self Assessment payment date",
      body: "If you make payments on account, the second one is due by 31 July 2027.",
    });
    expect(dateReminderNotification({ kind: "business", date: "2027-01-04" })).toEqual({
      title: "Business date",
      body: "A date you saved for your business in Flump is 4 January 2027.",
    });
  });
});

describe("the lines on Preferences", () => {
  it("says when the reminder comes, or that its day has passed", () => {
    const date = { kind: "fixedRate", date: "2027-03-31" } as const;
    expect(dateReminderLine(date, "2027-02-28", true)).toBe(
      "Ends 31 March 2027. Reminder on 28 February 2027.",
    );
    expect(dateReminderLine(date, "2026-09-30", false)).toBe(
      "Ends 31 March 2027. The reminder day, 30 September 2026, has passed.",
    );
    expect(
      dateReminderLine(
        { kind: "selfAssessment", date: "2027-07-31", payment: "july" },
        "2027-06-30",
        true,
      ),
    ).toBe("Payment date 31 July 2027. Reminder on 30 June 2027.");
    expect(dateReminderLine({ kind: "business", date: "2027-01-04" }, "2026-12-28", true)).toBe(
      "Due 4 January 2027. Reminder on 28 December 2026.",
    );
  });

  it("names the device in hand", () => {
    setDeviceNoun("iPad");
    expect(DATE_REMINDERS.description).toContain(
      "at 9am or later, if this iPad is switched on at 9am.",
    );
  });
});
