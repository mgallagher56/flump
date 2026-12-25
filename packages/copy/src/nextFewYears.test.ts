import type { NextYearsKind, NextYearsNote } from "@flump/finance-engine/plans";
import { NEXT_YEARS_KINDS } from "@flump/finance-engine/plans";
import { describe, expect, it } from "vite-plus/test";
import {
  NEXT_YEARS,
  NEXT_YEARS_BASIS,
  nextYearsNotes,
  nextYearsRowDate,
  nextYearsRowWords,
} from "./nextFewYears.js";

const WORDS: Readonly<Record<NextYearsKind, string>> = {
  lineStarts: "Car starts.",
  lineEnds: "Car ends.",
  lineOneMonth: "Car counts in this month only.",
  yearlyBill: "Car is due.",
  oneOffCost: "Car is due.",
  oneOffIn: "Car comes in.",
  fixedRateEnds: "The fixed rate on Car ends.",
  goalReached: "Car could be reached.",
  accountGoalReached: "The goal on Car could be reached.",
  debtPaidOff: "Car could be paid off.",
  mortgagePaidOff: "Car could be paid off.",
  planStarts: "Car starts in this plan.",
  planEnds: "Car ends in this plan.",
  planOneMonth: "Car is in this plan for this month only.",
  planChanges: "Car changes in this plan.",
  planChangeEnds: "The change to Car ends in this plan.",
  planStops: "Car stops in this plan.",
  planPaused: "Car is paused in this plan.",
  planPauseEnds: "The pause on Car ends in this plan.",
};
const NOTES: Array<NextYearsNote> = [
  "goals",
  "debts",
  "promoRevertAssumed",
  "minimumEstimated",
  "mortgage",
  "yearlyBills",
  "later",
  "plan",
];
const notes = nextYearsNotes({ notes: NOTES, lastYear: 2030, years: [], later: [] });

describe("your next few years", () => {
  it("says what happens in a month, one plain sentence for each kind", () => {
    expect(NEXT_YEARS_KINDS.map((kind) => nextYearsRowWords({ kind, name: "Car" }))).toEqual(
      NEXT_YEARS_KINDS.map((kind) => WORDS[kind]),
    );
  });

  it("names the month under a year and the year under Later", () => {
    const row = {
      kind: "lineEnds",
      month: "2045-06",
      name: "Car",
      basis: "saved",
      link: { entryId: "e1" },
    } as const;
    expect(nextYearsRowDate(row, false)).toBe("June");
    expect(nextYearsRowDate(row, true)).toBe("2045");
  });

  it("says what each kind of estimate rests on, and always leaves children's accounts out", () => {
    expect(notes).toHaveLength(NOTES.length + 1);
    expect(notes[2]).toBe("Assumes 24.9% APR once a 0% deal ends when no revert rate is saved.");
    expect(notes[6]).toBe("Dates after 2030 are listed by year.");
    expect(nextYearsNotes({ notes: [], lastYear: 2030, years: [], later: [] })).toEqual([
      "Children's accounts are not counted.",
    ]);
  });

  it("holds no amount, no judgement and nothing to do", () => {
    const all = [
      ...Object.values(NEXT_YEARS),
      ...Object.values(NEXT_YEARS_BASIS),
      ...Object.values(WORDS),
      ...notes,
    ];
    expect(
      all.filter(
        (text) =>
          text !== null &&
          /£|\b(should|consider|remortgage|switch|overpay|renew|in time|late|behind|on track|overdue|due soon|early|missed|best|better)\b/i.test(
            text,
          ),
      ),
    ).toEqual([]);
  });
});
