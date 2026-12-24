// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { homeCardLineViews } from "./homeCardLines";

describe("homeCardLineViews", () => {
  it("turns each point into percentages from the top left, with its words", () => {
    const views = homeCardLineViews({
      debt: null,
      mortgage: null,
      pension: null,
      savings: {
        recorded: [
          { month: "2026-11", value: 100, x: 0, y: 0 },
          { month: "2026-12", value: 150, x: 1 / 13, y: 0.25 },
        ],
        estimate: [
          { month: "2026-12", value: 150, x: 1 / 13, y: 0.25 },
          { month: "2027-12", value: 300, x: 1, y: 1 },
        ],
        checkedIn: false,
        monthly: 12.5,
        accountsFlat: 0,
        interestOnly: 0,
        growth: false,
      },
    });
    expect(views.debt).toBeNull();
    // 1/13 is 7.69%. A quarter of the way up is 75% from the top.
    expect(views.savings).toMatchObject({
      recorded: [
        [0, 100],
        [7.69, 75],
      ],
      ahead: [
        [7.69, 75],
        [100, 0],
      ],
      checkedIn: false,
      estimate: "£300 in Dec 2027",
      colour: "sage",
      ticks: [0, 7.69, 100],
    });
  });

  it("has nothing ahead without an estimate", () => {
    const line = {
      recorded: [
        { month: "2026-11", value: 100, x: 0, y: 0 },
        { month: "2026-12", value: 150, x: 1, y: 1 },
      ],
      estimate: null,
      checkedIn: true,
      monthly: 0,
      accountsFlat: 0,
      interestOnly: 0,
      growth: false,
    };
    const views = homeCardLineViews({ debt: null, mortgage: line, pension: null, savings: null });
    expect(views.mortgage?.ahead).toEqual([]);
    expect(views.mortgage?.ticks).toEqual([0, 100]);
    expect(views.mortgage?.labels.map((l) => [l.text, l.x])).toEqual([
      ["£100", 0],
      ["£150", 100],
      ["Nov 2026", 0],
      ["Now", 100],
    ]);
  });

  it.each([
    { back: 0, months: ["Dec 2027"], now: "5.75rem" },
    { back: 2, months: ["Oct 2026", "Dec 2027"], now: undefined },
    { back: 5, months: ["Jul 2026", "Dec 2027"], now: "18.5rem" },
    { back: 12, months: ["Dec 2025", "Dec 2027"], now: "11.75rem" },
  ])("with $back months behind it, writes now only where it fits", ({ back, months, now }) => {
    const x = back / (back + 12);
    const start = { 2: "2026-10", 5: "2026-07", 12: "2025-12" }[back];
    const here = { month: "2026-12", value: 100, x, y: 0.5 };
    const views = homeCardLineViews({
      debt: null,
      mortgage: null,
      pension: null,
      savings: {
        recorded: start ? [{ month: start, value: 100, x: 0, y: 0.5 }, here] : [here],
        estimate: [here, { month: "2027-12", value: 100, x: 1, y: 0.5 }],
        checkedIn: true,
        monthly: 1,
        accountsFlat: 0,
        interestOnly: 0,
        growth: false,
      },
    });
    const written = views.savings?.labels.filter((l) => l.row === "month") ?? [];
    expect(written.filter((l) => l.text !== "Now").map((l) => l.text)).toEqual(months);
    expect(written.find((l) => l.text === "Now")?.hideBelow).toBe(now);
  });
});
