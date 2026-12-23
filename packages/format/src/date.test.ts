import { describe, expect, it } from "vite-plus/test";
import {
  formatDate,
  formatDuration,
  formatMonthYear,
  formatRelativeTime,
  formatTaxYear,
  ordinalDay,
} from "./date.js";

describe("formatDate", () => {
  it("formats as D Mon YYYY", () => {
    expect(formatDate("2026-11-11")).toBe("11 Nov 2026");
    expect(formatDate("2026-09-01")).toBe("1 Sep 2026");
    expect(formatDate(new Date("2026-11-11T23:30:00Z"))).toBe("11 Nov 2026");
  });
  it("accepts ISO timestamps and epoch millis", () => {
    expect(formatDate(Date.parse("2026-01-05T00:00:00Z"))).toBe("5 Jan 2026");
    expect(formatDate("2026-03-02T10:00:00Z")).toBe("2 Mar 2026");
  });
  it("shows an instant on its UK date, not the UTC one", () => {
    // 23:30 UTC on 15 July is 00:30 BST on 16 July.
    expect(formatDate("2026-07-15T23:30:00Z")).toBe("16 Jul 2026");
    expect(formatDate(new Date("2026-07-15T23:30:00Z"))).toBe("16 Jul 2026");
    // 23:30 UTC on 31 July is already August in London; in January the two clocks agree.
    expect(formatMonthYear("2026-07-31T23:30:00Z")).toBe("Aug 2026");
    expect(formatMonthYear("2026-01-31T23:30:00Z")).toBe("Jan 2026");
  });
  it("returns the placeholder for missing or invalid input", () => {
    expect(formatDate(null)).toBe("Not set");
    expect(formatDate(undefined)).toBe("Not set");
    expect(formatDate("garbage")).toBe("Not set");
    expect(formatDate("2026-13-45")).toBe("Not set");
    expect(formatDate(null, { placeholder: "-" })).toBe("-");
  });
  it("names every month with its three-letter short form", () => {
    // The 15th of each month of 2026, January to December.
    const shortNames = [
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "May",
      "Jun",
      "Jul",
      "Aug",
      "Sep",
      "Oct",
      "Nov",
      "Dec",
    ];
    shortNames.forEach((name, i) => {
      const month = String(i + 1).padStart(2, "0");
      expect(formatDate(`2026-${month}-15`)).toBe(`15 ${name} 2026`);
    });
  });
  it("rejects a date-only string that is not a real calendar date", () => {
    // February 2026 has 28 days and April has 30, so neither the 30th of February nor the 31st
    // of April exists; they must not roll over into March or May.
    expect(formatDate("2026-02-30")).toBe("Not set");
    expect(formatDate("2026-04-31")).toBe("Not set");
    expect(formatMonthYear("2026-02-30")).toBe("Not set");
  });
  it("does not read a date out of surrounding text", () => {
    // Text before or after the date makes the whole string something other than a date.
    expect(formatDate("x2026-03-02")).toBe("Not set");
    expect(formatDate("2026-02-01x")).toBe("Not set");
  });
});

describe("formatRelativeTime", () => {
  const now = new Date("2026-11-12T12:00:00Z");
  const ago = (ms: number) => new Date(now.getTime() - ms);
  const MIN = 60_000;
  const HOUR = 60 * MIN;
  const DAY = 24 * HOUR;

  it("formats past and future in plain English", () => {
    expect(formatRelativeTime(ago(30_000), now)).toBe("just now");
    expect(formatRelativeTime(ago(-30_000), now)).toBe("just now");
    expect(formatRelativeTime(ago(MIN), now)).toBe("1 minute ago");
    expect(formatRelativeTime(ago(5 * MIN), now)).toBe("5 minutes ago");
    expect(formatRelativeTime(ago(HOUR), now)).toBe("1 hour ago");
    expect(formatRelativeTime(ago(3 * HOUR), now)).toBe("3 hours ago");
    expect(formatRelativeTime(ago(DAY), now)).toBe("yesterday");
    expect(formatRelativeTime(ago(-DAY), now)).toBe("tomorrow");
    expect(formatRelativeTime(ago(3 * DAY), now)).toBe("3 days ago");
    expect(formatRelativeTime(ago(7 * DAY), now)).toBe("last week");
    expect(formatRelativeTime(ago(-7 * DAY), now)).toBe("next week");
    expect(formatRelativeTime(ago(14 * DAY), now)).toBe("2 weeks ago");
    expect(formatRelativeTime(ago(30 * DAY), now)).toBe("last month");
    expect(formatRelativeTime(ago(90 * DAY), now)).toBe("3 months ago");
    expect(formatRelativeTime(ago(-30 * DAY), now)).toBe("next month");
    expect(formatRelativeTime(ago(365 * DAY), now)).toBe("last year");
    expect(formatRelativeTime(ago(-365 * DAY), now)).toBe("next year");
    expect(formatRelativeTime(ago(800 * DAY), now)).toBe("2 years ago");
    expect(formatRelativeTime(ago(-2 * HOUR), now)).toBe("in 2 hours");
    expect(formatRelativeTime(ago(-5 * MIN), now)).toBe("in 5 minutes");
    expect(formatRelativeTime(ago(-MIN), now)).toBe("in 1 minute");
  });
  it("accepts strings and returns placeholder for invalid", () => {
    expect(formatRelativeTime("2026-11-12T11:00:00Z", now)).toBe("1 hour ago");
    expect(formatRelativeTime("nope", now)).toBe("Not set");
    expect(formatRelativeTime(null, now)).toBe("Not set");
  });
});

describe("formatTaxYear", () => {
  it("formats start year as YYYY/YY", () => {
    expect(formatTaxYear(2025)).toBe("2025/26");
    expect(formatTaxYear(1999)).toBe("1999/00");
    expect(formatTaxYear(2009)).toBe("2009/10");
  });
});

describe("formatMonthYear", () => {
  it("formats short and long month names", () => {
    expect(formatMonthYear("2030-03-01")).toBe("Mar 2030");
    expect(formatMonthYear("2030-03-01", { month: "long" })).toBe("March 2030");
    expect(formatMonthYear(new Date("2026-09-30T10:00:00Z"))).toBe("Sep 2026");
  });
  it("names every month in full with month: long", () => {
    // The first of each month of 2030, January to December.
    const longNames = [
      "January",
      "February",
      "March",
      "April",
      "May",
      "June",
      "July",
      "August",
      "September",
      "October",
      "November",
      "December",
    ];
    longNames.forEach((name, i) => {
      const month = String(i + 1).padStart(2, "0");
      expect(formatMonthYear(`2030-${month}-01`, { month: "long" })).toBe(`${name} 2030`);
    });
  });
  it("returns the placeholder for missing or invalid input", () => {
    expect(formatMonthYear(undefined)).toBe("Not set");
    expect(formatMonthYear("nope", { placeholder: "-" })).toBe("-");
  });
});

describe("formatDuration", () => {
  it("reads months as years and months, dropping a zero part", () => {
    expect(formatDuration(40)).toBe("3 years 4 months");
    expect(formatDuration(24)).toBe("2 years");
    expect(formatDuration(13)).toBe("1 year 1 month");
    expect(formatDuration(0)).toBe("0 months");
    expect(formatDuration(11.6)).toBe("1 year");
  });
  it("returns the placeholder for negative, missing or non-finite input", () => {
    expect(formatDuration(-3)).toBe("Not set");
    expect(formatDuration(undefined)).toBe("Not set");
    expect(formatDuration(Number.POSITIVE_INFINITY, { placeholder: "-" })).toBe("-");
  });
});

describe("ordinalDay", () => {
  it("gives the en-GB ordinal for each day of a month, teens included", () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 30, 31].map(ordinalDay)).toEqual([
      "1st",
      "2nd",
      "3rd",
      "4th",
      "11th",
      "12th",
      "13th",
      "21st",
      "22nd",
      "23rd",
      "30th",
      "31st",
    ]);
  });

  it("matches Intl's en-GB ordinal rules for every day 1 to 31", () => {
    // Intl is the reference here only: the function itself uses none, as Hermes on Android may not.
    const rules = new Intl.PluralRules("en-GB", { type: "ordinal" });
    const suffix: Record<string, string> = { one: "st", two: "nd", few: "rd", other: "th" };
    for (let day = 1; day <= 31; day += 1) {
      expect(ordinalDay(day)).toBe(`${day}${suffix[rules.select(day)]}`);
    }
  });
});
