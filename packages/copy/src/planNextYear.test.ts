import { describe, expect, it } from "vite-plus/test";
import { PLAN_LINE_WORDS } from "./planAChange.js";
import { planFullWords } from "./planAChangeForms.js";
import { nextYearLineNote, PLAN_NEXT_YEAR } from "./planNextYear.js";

const YEAR = { from: "2027-01", to: "2027-12" };

describe("Plan next year", () => {
  it.each([
    [PLAN_NEXT_YEAR.years(YEAR), "This plans January 2027 to December 2027."],
    [PLAN_NEXT_YEAR.totals(YEAR), "January 2027 to December 2027"],
    [PLAN_NEXT_YEAR.sameOrChanges("Rent"), "Rent next year"],
    [PLAN_NEXT_YEAR.now(950, "monthly"), "It is £950 a month in your budget."],
    [PLAN_NEXT_YEAR.fieldOf("First month", "Bills"), "First month, Bills"],
    [
      PLAN_NEXT_YEAR.later(1100, "monthly", "2027-06"),
      "Your budget changes it to £1,100 a month from June 2027.",
    ],
    [PLAN_NEXT_YEAR.endsFirst("2027-06"), "It ends in June 2027."],
    [
      PLAN_NEXT_YEAR.planned("Food"),
      "Food already changes in this plan. That change can be edited in the plan.",
    ],
    [PLAN_NEXT_YEAR.risen(120, 124.2, "monthly"), "£120 becomes £124.20 a month."],
    [PLAN_NEXT_YEAR.billDue("Car insurance", ["2027-03"]), "Car insurance is due in March"],
    [
      PLAN_NEXT_YEAR.billDue("Water", ["2027-01", "2027-04", "2027-07"]),
      "Water is due in January, April and July",
    ],
    [PLAN_NEXT_YEAR.renewalNow(600), "It is £600 in your budget."],
    [PLAN_NEXT_YEAR.renewalNext("Car insurance"), "Car insurance next year"],
    [
      PLAN_NEXT_YEAR.oneOff("Christmas", 480, "2026-12"),
      "Your budget has £480 for Christmas in December 2026.",
    ],
    [PLAN_NEXT_YEAR.oneOffAgain("Christmas", "2027-12"), "Add Christmas for December 2027"],
    [PLAN_NEXT_YEAR.ends("Nursery", "2027-08"), "Nursery ends in August 2027"],
  ])("reads %#", (words, expected) => {
    expect(words).toBe(expected);
  });

  it("says under a line what it is, what a percentage makes of it, or why it takes none", () => {
    const line = {
      ref: { entryId: "food" },
      key: "food",
      name: "Food",
      category: "expenses",
      amount: 200,
      frequency: "monthly",
      joint: false,
      changes: [{ month: "2027-09", amount: 300 }],
      from: "2027-01",
      to: "2027-10",
    } as const;
    const now =
      "It is £200 a month in your budget. Your budget changes it to £300 a month from September 2027.";
    expect(nextYearLineNote(line, [], true)).toBe(now);
    expect(nextYearLineNote(line, [], false)).toBe(`${now} It ends in October 2027.`);
    expect(nextYearLineNote({ ...line, amount: null }, [], false)).toBe(PLAN_NEXT_YEAR.noAmount);
    const risen = [
      { from: "2027-04", was: 200, amount: 220 },
      { from: "2027-09", was: 300, amount: 330 },
    ];
    expect(nextYearLineNote(line, risen, true)).toBe(
      "£200 becomes £220 a month. From September 2027, £300 becomes £330 a month.",
    );
  });

  it("names a line by its category when it has no name", () => {
    expect(PLAN_LINE_WORDS.lineName({ name: " ", category: "bills" })).toBe("Bills");
    expect(PLAN_LINE_WORDS.lineName({ name: "Energy", category: "bills" })).toBe("Energy");
  });

  it("asks for more room when its changes do not fit, as the other long forms do", () => {
    expect(planFullWords("nextYear")).toBe(planFullWords("haveChild"));
  });
});
