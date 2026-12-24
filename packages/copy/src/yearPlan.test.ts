import { figureKnown, figureUnknown } from "@flump/finance-engine";
import { describe, expect, it } from "vite-plus/test";
import {
  barText,
  largestText,
  leftOverOverText,
  landsText,
  lineDatesText,
  monthRange,
  monthResult,
  notSetText,
  setAsideText,
  shareText,
  shortMonthName,
  shortMonthsNeed,
  shortMonthText,
  shortOverText,
  yearPlanDigits,
  yearPlanRange,
  yearStartOptions,
} from "./yearPlan.js";

const line = (name: string, amount: number, over = {}) => ({
  id: name,
  name,
  amount,
  category: "bills",
  kind: "out" as const,
  ...over,
});
const short = (over = {}) => ({
  amount: 400,
  fromEarlierMonths: 400,
  needed: 0,
  fromSavings: 0,
  beyondSavings: 0,
  ...over,
});
const figures = (leftOver: number | null) =>
  figureKnown({ income: 1, goingOut: 1, saved: 0, leftOver });
const month = (amount: number) => ({
  month: "2027-01",
  timing: "ahead" as const,
  figures: figureKnown({ income: 0, goingOut: amount, saved: 0, leftOver: 0 }),
  lines: [line("a", amount)],
  short: null,
  kept: 0,
});

describe("year plan words", () => {
  it("lists the next 12 months, then every month from January, April named for the UK", () => {
    const uk = yearStartOptions(true);
    expect(uk).toHaveLength(13);
    expect(uk.slice(0, 2)).toEqual([
      { month: null, label: "The next 12 months" },
      { month: 1, label: "January" },
    ]);
    expect(uk[4]?.label).toBe("April is closest to the UK tax year");
    expect(yearStartOptions(false)[4]?.label).toBe("April");
  });

  it("names the months a plan runs over", () => {
    expect(monthRange("2027-01", "2027-12")).toBe("January to December 2027");
    expect(monthRange("2027-04", "2028-03")).toBe("April 2027 to March 2028");
    expect(shortMonthName("2027-09")).toBe("Sep");
  });

  it("says short in the same words as any figure, and never £0 for one not set", () => {
    expect(monthResult({ figures: figures(200) }, 0)).toBe("£200 left over");
    expect(monthResult({ figures: figures(-400) }, 0)).toBe("Short by £400");
    expect(monthResult({ figures: figures(null) }, 0)).toBe("Not set");
    expect(monthResult({ figures: figureUnknown(["annualSalary"], "not-set") }, 0)).toBe("Not set");
  });

  it("names the largest bill that lands and counts the rest", () => {
    expect(landsText([line("Rent", 900)], 0)).toBe("");
    const car = line("Car insurance", 600, { lands: true });
    expect(landsText([car], 0)).toBe("Car insurance £600");
    expect(landsText([line("MOT", 60, { lands: true }), car], 0)).toBe(
      "Car insurance £600 and 1 more",
    );
  });

  it("says where a short month could draw from, in order", () => {
    expect(shortMonthText(short(), 0)).toEqual([
      "£400 left over from earlier months, if you keep it.",
    ]);
    const split = short({
      fromEarlierMonths: 200,
      needed: 200,
      fromSavings: 80,
      beyondSavings: 120,
    });
    expect(shortMonthText(split, 0).slice(1)).toEqual([
      "£80 from your savings accounts.",
      "£120 more than your savings in Flump.",
    ]);
    const noSavings = short({
      fromEarlierMonths: 0,
      needed: 400,
      fromSavings: null,
      beyondSavings: null,
    });
    expect(shortMonthText(noSavings, 0)).toEqual(["£400 more than earlier months leave."]);
    expect(shortMonthText(short({ fromEarlierMonths: null, needed: null }), 0)).toEqual([
      "An earlier month is not set, so what it leaves is not known.",
    ]);
  });

  it("says what is set aside and by when, and what short months need", () => {
    expect(setAsideText({ from: "2027-02", to: "2027-12" })).toBe(
      "Set aside by the end of December 2027. This adds up the savings entries in your budget from February 2027.",
    );
    expect(shortMonthsNeed(300, true, 0)).toBe(
      "Short months would need £300 from your savings accounts.",
    );
    expect(shortMonthsNeed(0, true, 0)).toBe("");
    expect(shortMonthsNeed(null, true, 0)).toBe("");
  });

  it("names the entries that are not set", () => {
    expect(notSetText(["Rent"])).toBe(
      "Rent is not set in your budget, so there is no total for the year.",
    );
    expect(notSetText(["Pay", "Rent", "Loan"])).toContain("Pay, Rent and Loan are not set");
  });

  it("says when an entry runs for part of the year", () => {
    expect(lineDatesText(line("a", 1))).toBeUndefined();
    expect(lineDatesText(line("a", 1, { startMonth: "2027-09" }))).toBe("Starts September 2027");
    expect(lineDatesText(line("a", 1, { oneOff: true, endMonth: "2027-03" }))).toBe(
      "Once in March 2027",
    );
  });

  it("shows pence everywhere once one figure has pence, so what shows adds up", () => {
    expect(yearPlanDigits({ months: [month(10), month(20)] })).toBe(0);
    expect(yearPlanDigits({ months: [month(10), month(20.5)] })).toBe(2);
    const drawn = short({ fromEarlierMonths: 0, fromSavings: 100.5, beyondSavings: 299.5 });
    expect(yearPlanDigits({ months: [{ ...month(10), short: drawn }] })).toBe(2);
  });

  it("names the months a figure covers, one month or several", () => {
    const year = { from: "2027-01", to: "2027-11" };
    const one = { from: "2027-11", to: "2027-11" };
    expect(leftOverOverText(year)).toBe("Left over from January to November 2027");
    expect(leftOverOverText(one)).toBe("Left over in November 2027");
    expect(shortOverText(year)).toBe("Short from January to November 2027");
    expect(yearPlanRange({ months: [month(1), { ...month(1), month: "2027-12" }] })).toBe(
      "January to December 2027",
    );
    expect(yearPlanRange({ months: [] })).toBe("");
  });

  it("says the year's money in and out in words, whichever way it goes", () => {
    const lists = { incomeLines: [], groups: [], savedLines: [], largest: null };
    const year = { ...lists, income: 1200, goingOut: 900, saved: 100 };
    expect(barText({ ...year, bar: null, leftOver: 200 }, 0)).toBe(
      "Of £1,200 coming in, £900 goes out, £100 is saved and £200 is left over.",
    );
    const against = { kind: "against" as const, income: 100, out: 100 };
    expect(barText({ ...year, goingOut: 1500, bar: against, leftOver: -400 }, 0)).toBe(
      "£1,200 comes in and £1,600 goes out or is saved.",
    );
    expect(largestText(line("Rent", 10_800), 0)).toBe(
      "Rent is the largest single entry over the year at £10,800.",
    );
    expect(shareText("42%")).toBe("42% of going out");
  });
});
