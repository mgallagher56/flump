import type { HomeLineGraphProps } from "./HomeLineGraph";

type Points = HomeLineGraphProps["line"]["recorded"];

const run = (from: number, to: number, [low, high]: [number, number], count = 13): Points =>
  Array.from({ length: count }, (_, i) => ({
    month: "2026-11",
    value: 0,
    x: from + ((to - from) * i) / (count - 1),
    y: low + ((high - low) * i) / (count - 1),
  }));

const words = {
  summary:
    "Savings and investments from £15,200 in December 2025 to £21,050 now. Estimate: £27,300 in December 2027.",
  axis: { start: "Dec 2025", now: "Now", end: "Dec 2027" },
  ends: { first: "£15.2k", last: "£27.3k" },
};

export const homeLineGraphStates = {
  full: {
    line: {
      recorded: run(0, 0.5, [0.1, 0.5]),
      estimate: run(0.5, 1, [0.5, 0.95]),
      checkedIn: true,
    },
    words,
    tone: "sage",
    testID: "home-line",
  },
  noHistory: {
    line: {
      recorded: [{ month: "2026-11", value: 0, x: 0, y: 0.3 }],
      estimate: run(0, 1, [0.3, 0.8]),
      checkedIn: false,
    },
    words: {
      ...words,
      axis: { ...words.axis, start: null },
      ends: { first: "£21.1k", last: "£27.3k" },
    },
    tone: "sky",
    testID: "home-line",
  },
  newDebt: {
    line: {
      recorded: [{ month: "2026-11", value: 0, x: 0, y: 1 }],
      estimate: run(0, 1, [1, 0.4]),
      checkedIn: true,
    },
    words: {
      ...words,
      axis: { ...words.axis, start: null },
      ends: { first: "£5.2k", last: "£2.1k" },
    },
    tone: "apricot",
    testID: "home-line",
  },
  noEstimate: {
    line: { recorded: run(0, 1, [0.8, 0.3]), estimate: null, checkedIn: true },
    words: {
      ...words,
      axis: { ...words.axis, end: null },
      ends: { first: "£1.3k", last: "£650" },
    },
    tone: "apricot",
    testID: "home-line",
  },
} satisfies Record<string, HomeLineGraphProps>;
