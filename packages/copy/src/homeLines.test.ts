import type { HomeCardLine } from "@flump/finance-engine";
import { describe, expect, it } from "vite-plus/test";
import { homeLineWords, withLineNotes } from "./homeLines.js";

const point = (month: string, value: number) => ({ month, value, x: 0, y: 0 });

const LINE: HomeCardLine = {
  recorded: [point("2025-09", 9800.4), point("2026-12", 12_480)],
  estimate: [point("2026-12", 12_480), point("2027-12", 16_047.6)],
  checkedIn: true,
  monthly: 250,
  accountsFlat: 0,
  interestOnly: 0,
  growth: true,
};

describe("the words for a Home card's graph", () => {
  it("history and an estimate", () => {
    expect(homeLineWords("savings", LINE)).toEqual({
      summary:
        "Savings and investments from £9,800 in September 2025 to £12,480 now. Estimate: £16,048 in December 2027.",
      estimate: "£16,048 in Dec 2027",
      notes: [
        "On the graph, the solid line is recorded balances, from £9,800 in September 2025.",
        "The dotted line is an estimate.",
        "The estimate assumes you keep saving £250 a month, at today's saved rates.",
      ],
      axis: { start: "Sep 2025", now: "Now", end: "Dec 2027" },
      ends: { first: "£9.8k", last: "£16k" },
    });
  });

  it("an estimate with no history", () => {
    const words = homeLineWords("pension", { ...LINE, recorded: [point("2026-12", 28_940)] });
    expect(words.summary).toBe("Pension pots of £28,940 now. Estimate: £16,048 in December 2027.");
    expect(words.notes).toEqual([
      "On the graph, the dotted line is an estimate.",
      "The estimate assumes £250 a month keeps being paid in, at today's saved rates.",
    ]);
    expect(words.axis).toEqual({ start: null, now: "Now", end: "Dec 2027" });
    expect(words.ends).toEqual({ first: "£28.9k", last: "£16k" });
  });

  it("shortens the two ends to three figures", () => {
    const line = { ...LINE, recorded: [point("2026-06", 140_240), point("2026-12", 150_100)] };
    expect(homeLineWords("savings", { ...line, estimate: null }).ends).toEqual({
      first: "£140k",
      last: "£150k",
    });
    // Pennies apart: the same amount at both ends.
    const flat = { ...LINE, recorded: [point("2026-06", 950.01), point("2026-12", 950.07)] };
    expect(homeLineWords("savings", { ...flat, estimate: null }).ends).toEqual({
      first: "£950",
      last: "£950",
    });
  });

  it("history with no estimate", () => {
    expect(homeLineWords("mortgage", { ...LINE, estimate: null })).toEqual({
      summary: "Mortgage balance from £9,800 in September 2025 to £12,480 now.",
      estimate: null,
      notes: ["On the graph, the solid line is recorded balances, from £9,800 in September 2025."],
      axis: { start: "Sep 2025", now: "Now", end: null },
      ends: { first: "£9.8k", last: "£12.5k" },
    });
  });

  it("says what is left of a debt, and what the mortgage estimate pays", () => {
    const debt = homeLineWords("debt", LINE);
    expect(debt.estimate).toBe("£16,048 left in Dec 2027");
    expect(debt.notes[2]).toBe(
      "The estimate uses the same minimum payments as your debt-free date.",
    );
    expect(homeLineWords("mortgage", LINE).notes[2]).toBe(
      "The estimate assumes you keep paying £250 a month at today's saved rate.",
    );
  });

  it.each(["savings", "pension"] as const)("%s with a rate and nothing paid in", (key) => {
    expect(homeLineWords(key, { ...LINE, monthly: 0 }).notes[2]).toBe(
      "The estimate assumes today's saved rates, with nothing more paid in.",
    );
  });

  it.each([
    [1, "1 account stays at today's balance, as it has no saved rate or payment to use."],
    [2, "2 accounts stay at today's balance, as they have no saved rate or payment to use."],
  ])("%i accounts with nothing to work from", (accountsFlat, sentence) => {
    expect(homeLineWords("savings", { ...LINE, accountsFlat }).notes[3]).toBe(sentence);
  });

  it.each([
    ["savings", "The estimate assumes you keep saving £250 a month, with no interest or growth."],
    [
      "pension",
      "The estimate assumes £250 a month keeps being paid in, with no interest or growth.",
    ],
  ] as const)("%s with no saved rate", (key, sentence) => {
    expect(homeLineWords(key, { ...LINE, growth: false }).notes[2]).toBe(sentence);
  });

  it("writes pennies a month as pennies", () => {
    expect(homeLineWords("savings", { ...LINE, monthly: 0.01 }).notes[2]).toBe(
      "The estimate assumes you keep saving £0.01 a month, at today's saved rates.",
    );
  });

  it.each([
    [1, "Your interest-only mortgage stays at today's balance."],
    [2, "Your interest-only mortgages stay at today's balance."],
  ])("%i interest-only", (interestOnly, sentence) => {
    expect(homeLineWords("mortgage", { ...LINE, interestOnly }).notes[3]).toBe(sentence);
  });
});

describe("withLineNotes", () => {
  const working = {
    kind: "sum",
    figureLabel: "savings",
    parts: [],
    total: 1,
    resultLabel: "savings",
  } as const;

  it("adds the graph's notes after the working's own", () => {
    expect(withLineNotes({ ...working, parts: [] }, ["Two."]).notes).toEqual(["Two."]);
    expect(
      withLineNotes({ ...working, parts: [], notes: ["One."], layoutNotes: ["1."] }, ["Two."]),
    ).toMatchObject({ notes: ["One.", "Two."], layoutNotes: ["1.", "Two."] });
  });
});
