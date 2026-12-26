import { selectNetWorthTrend } from "@flump/finance-engine";
import type { NetWorthTrend } from "@flump/finance-engine";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vite-plus/test";
import { netWorthDelta } from "~/features/dashboard/netWorthDelta";
import { NetWorthTrendBars, readoutLine, todayLine } from "./NetWorthTrendBars";

const rec = (month: string, netWorth: number) => ({ month, netWorth, allCarried: false });
const carried = (month: string, netWorth: number) => ({ month, netWorth, allCarried: true });

const trendOf = (
  points: Parameters<typeof selectNetWorthTrend>[0],
  options: Parameters<typeof selectNetWorthTrend>[1] = {},
): NetWorthTrend => {
  const trend = selectNetWorthTrend(points, options);
  if (!trend) {
    throw new Error("fixture must draw");
  }
  return trend;
};

const rects = (container: HTMLElement) => [
  ...container.querySelectorAll<SVGRectElement>("rect[data-month]"),
];
const gapDots = (container: HTMLElement) => [...container.querySelectorAll("[data-gap-dot]")];

const three = () => trendOf([rec("2026-09", 1000), rec("2026-10", -2500), rec("2026-11", 4000)]);
const readout = () => screen.queryByTestId("net-worth-trend-readout");
const bar = (container: HTMLElement, month: string) =>
  container.querySelector(`rect[data-month="${month}"]`);
const hit = (container: HTMLElement, month: string): Element => {
  const found = container.querySelector(`rect[data-hit="${month}"]`);
  if (!found) {
    throw new Error(`no hit area for ${month}`);
  }
  return found;
};
const items = () => screen.getAllByRole("button");

describe("NetWorthTrendBars", () => {
  it("draws solid rounded bars at the engine's fitted heights, with the latest full ink and earlier 60%", () => {
    // Values 10,000, 12,000, 15,000 -> fittedHeight: 30, 58, 100.
    // Plot height = 82 (TOP 10 to BASE 92):
    //   30% -> h = 24.6, y = 67.4
    //   58% -> h = 47.56, y = 44.44
    //   100% -> h = 82, y = 10
    // Baseline sits at BASE + 2 = 94.
    const { container } = render(
      <NetWorthTrendBars
        trend={trendOf([rec("2026-09", 10_000), rec("2026-10", 12_000), rec("2026-11", 15_000)])}
      />,
    );
    const bars = rects(container);
    expect(bars.map((r) => [r.getAttribute("y"), r.getAttribute("height")])).toEqual([
      ["67.4", "24.6"],
      ["44.44", "47.56"],
      ["10", "82"],
    ]);
    // Width 18, rx 7, solid fill="currentColor", latest opacity 1, earlier 0.6.
    expect(bars.map((r) => r.getAttribute("width"))).toEqual(["18", "18", "18"]);
    expect(bars.map((r) => r.getAttribute("rx"))).toEqual(["7", "7", "7"]);
    expect(bars.map((r) => r.getAttribute("fill"))).toEqual([
      "currentColor",
      "currentColor",
      "currentColor",
    ]);
    expect(bars.map((r) => r.getAttribute("opacity"))).toEqual(["0.6", "0.6", "1"]);
    expect(bars.map((r) => r.dataset.latest)).toEqual(["false", "false", "true"]);
    expect(bars[2]?.getAttribute("class")).toContain("text.heroFigure");
    expect(bars[0]?.getAttribute("class")).toContain("text.onHero");
    expect(screen.getByTestId("net-worth-trend-plot").getAttribute("viewBox")).toBe("0 0 280 100");
    const zeroLine = container.querySelector("[data-zero-line]");
    expect(zeroLine?.getAttribute("y1")).toBe("94");
    expect(zeroLine?.getAttribute("opacity")).toBe("0.6");
  });

  it("draws level bars at 60% height when months are within the level threshold", () => {
    // Spread 50 < £100 -> level = true -> all bars at 60% of 82 = 49.2, y = 92 - 49.2 = 42.8.
    const { container } = render(
      <NetWorthTrendBars
        trend={trendOf([rec("2026-09", 42_100), rec("2026-10", 42_120), rec("2026-11", 42_150)])}
      />,
    );
    const bars = rects(container);
    expect(bars.map((r) => [r.getAttribute("y"), r.getAttribute("height")])).toEqual([
      ["42.8", "49.2"],
      ["42.8", "49.2"],
      ["42.8", "49.2"],
    ]);
  });

  it("draws one month right-aligned at 60% height with a singular intro", () => {
    const { container } = render(<NetWorthTrendBars trend={trendOf([rec("2026-11", 42_000)])} />);
    const bars = rects(container);
    expect(bars).toHaveLength(1);
    expect(bars[0]?.getAttribute("x")).toBe("247");
    expect(bars[0]?.getAttribute("y")).toBe("42.8");
    expect(bars[0]?.getAttribute("height")).toBe("49.2");
    expect(bars[0]?.getAttribute("opacity")).toBe("1");
    expect(screen.getByText("Net worth at your latest monthly check-in.")).toBeDefined();
  });

  it("hides the drawing and reads the months and figures plainly instead", () => {
    const { container } = render(
      <NetWorthTrendBars
        trend={trendOf([rec("2026-09", 1000), rec("2026-10", 2000), rec("2026-11", 4000)])}
      />,
    );
    expect(screen.getByTestId("net-worth-trend-plot").getAttribute("aria-hidden")).toBe("true");
    expect(
      screen.getByText("Net worth at your last 3 monthly check-ins, oldest first."),
    ).toBeDefined();
    expect(screen.getAllByRole("listitem").map((li) => li.textContent)).toEqual([
      "September 2026: £1,000",
      "October 2026: £2,000",
      "November 2026, the latest: £4,000",
    ]);
    expect(container.textContent).not.toMatch(/\b(up|down|rose|fell|increase|decrease)\b|%|\+/i);
  });

  it("appends Today: £... only when this month has no check-in yet (G8)", () => {
    // 630,000, 641,700, Today 641,700 -> spread 11,700 >= 0.5% (3,208.5) -> fitted 30%, 100%, 100%.
    const { container, rerender } = render(
      <NetWorthTrendBars
        trend={trendOf([rec("2026-10", 630_000), rec("2026-11", 641_700)], {
          now: { month: "2026-12", netWorth: 641_700 },
        })}
      />,
    );
    // "Same as November": last two bars are equal height (100% -> 82).
    const bars = rects(container);
    expect(bars.map((r) => r.getAttribute("height"))).toEqual(["24.6", "82", "82"]);
    expect(bars.map((r) => r.dataset.today)).toEqual(["false", "false", "true"]);
    // Intro counts check-ins only (2).
    expect(
      screen.getByText("Net worth at your last 2 monthly check-ins, oldest first."),
    ).toBeDefined();
    expect(screen.getAllByRole("listitem").map((li) => li.textContent)).toEqual([
      "October 2026: £630,000",
      "November 2026: £641,700",
      "Today: £641,700",
    ]);
    expect(todayLine(-6400)).toBe("Today: minus £6,400");

    // When December is checked in, no Today line appears.
    rerender(
      <NetWorthTrendBars
        trend={trendOf(
          [rec("2026-10", 630_000), rec("2026-11", 641_700), rec("2026-12", 641_700)],
          {
            now: { month: "2026-12", netWorth: 641_700 },
          },
        )}
      />,
    );
    expect(screen.queryByText(/^Today:/)).toBeNull();
  });

  it("draws one dot per missing month up to three and names the full missed range", () => {
    // 2 missed months (Aug, Sep) -> 2 dots; then 5 missed months -> capped at 3 dots.
    const { container, rerender } = render(
      <NetWorthTrendBars
        trend={trendOf([
          rec("2026-06", 1000),
          rec("2026-07", 1100),
          carried("2026-08", 1100),
          carried("2026-09", 1100),
          rec("2026-10", 1300),
        ])}
      />,
    );
    expect(gapDots(container)).toHaveLength(2);
    for (const dot of gapDots(container)) {
      expect(dot.getAttribute("cy")).toBe("90");
      expect(dot.getAttribute("opacity")).toBe("0.6");
    }
    expect(screen.getAllByRole("listitem").map((li) => li.textContent)).toEqual([
      "June 2026: £1,000",
      "July 2026: £1,100",
      "No check-ins from August 2026 to September 2026",
      "October 2026, the latest: £1,300",
    ]);

    rerender(<NetWorthTrendBars trend={trendOf([rec("2026-05", 1000), rec("2026-11", 1500)])} />);
    expect(gapDots(container)).toHaveLength(3);
    expect(screen.getByText("No check-ins from June 2026 to October 2026")).toBeDefined();
  });

  it("draws a single missed month as one dot and names it", () => {
    const { container } = render(
      <NetWorthTrendBars
        trend={trendOf([rec("2026-08", 1000), rec("2026-09", 1100), rec("2026-11", 1300)])}
      />,
    );
    expect(gapDots(container)).toHaveLength(1);
    expect(screen.getByText("No check-in for October 2026")).toBeDefined();
  });

  it("uses uncropped zero-line geometry when any month is zero or below", () => {
    // Crossing zero: [-1000, 1000, 3000], zeroLine = 75 -> zeroY = 10 + 0.75 * 82 = 71.5.
    const { container, rerender } = render(
      <NetWorthTrendBars
        trend={trendOf([rec("2026-09", -1000), rec("2026-10", 1000), rec("2026-11", 3000)])}
      />,
    );
    expect(container.querySelector("[data-zero-line]")?.getAttribute("y1")).toBe("71.5");
    expect(rects(container).map((r) => [r.getAttribute("y"), r.getAttribute("height")])).toEqual([
      ["71.5", "20.5"],
      ["51", "20.5"],
      ["10", "61.5"],
    ]);
    expect(screen.getAllByRole("listitem")[0]?.textContent).toBe("September 2026: minus £1,000");

    // All negative: [-4000, -2000, -1000] -> zeroY = 10.
    rerender(
      <NetWorthTrendBars
        trend={trendOf([rec("2026-09", -4000), rec("2026-10", -2000), rec("2026-11", -1000)])}
      />,
    );
    expect(container.querySelector("[data-zero-line]")?.getAttribute("y1")).toBe("10");
    expect(rects(container).map((r) => [r.getAttribute("y"), r.getAttribute("height")])).toEqual([
      ["10", "82"],
      ["10", "41"],
      ["10", "20.5"],
    ]);

    // Month at exactly zero: no bar drawn for zero, still listed.
    rerender(
      <NetWorthTrendBars
        trend={trendOf([rec("2026-09", 0), rec("2026-10", 1000), rec("2026-11", 2000)])}
      />,
    );
    expect(container.querySelector("[data-zero-line]")?.getAttribute("y1")).toBe("92");
    expect(rects(container).map((r) => r.dataset.month)).toEqual(["2026-10", "2026-11"]);
    expect(screen.getAllByRole("listitem")[0]?.textContent).toBe("September 2026: £0");
  });

  it("keeps its system ink under forced colours", () => {
    const { container } = render(
      <NetWorthTrendBars
        trend={trendOf([rec("2026-09", 1000), rec("2026-10", 2000), rec("2026-11", 4000)])}
      />,
    );
    const plot = screen.getByTestId("net-worth-trend-plot");
    expect(plot.getAttribute("class")).toContain("forced-color-adjust_none");
    for (const r of rects(container)) {
      expect(r.getAttribute("class")).toContain("highContrast:c_CanvasText");
    }
  });

  it("uses no inline styles", () => {
    const { container } = render(
      <NetWorthTrendBars
        trend={trendOf([rec("2026-09", 1000), rec("2026-10", 2000), rec("2026-11", 4000)])}
      />,
    );
    expect(container.querySelector("[style]")).toBeNull();
  });

  describe("hidden sentences and drawing agree across every engine case (W2)", () => {
    const cases: Array<{
      name: string;
      points: Parameters<typeof selectNetWorthTrend>[0];
      now?: { month: string; netWorth: number } | null;
      expectedRectCount: number;
      expectedDots: number;
      expectedItems: Array<string>;
    }> = [
      {
        name: "rising run without today",
        points: [rec("2026-09", 10_000), rec("2026-10", 12_000), rec("2026-11", 15_000)],
        expectedRectCount: 3,
        expectedDots: 0,
        expectedItems: [
          "September 2026: £10,000",
          "October 2026: £12,000",
          "November 2026, the latest: £15,000",
        ],
      },
      {
        name: "falling run without today",
        points: [rec("2026-09", 50_000), rec("2026-10", 52_000), rec("2026-11", 48_000)],
        expectedRectCount: 3,
        expectedDots: 0,
        expectedItems: [
          "September 2026: £50,000",
          "October 2026: £52,000",
          "November 2026, the latest: £48,000",
        ],
      },
      {
        name: "level by share (< 0.5%, R7 allows level bars with up delta)",
        points: [rec("2026-09", 99_501), rec("2026-10", 99_800), rec("2026-11", 100_000)],
        expectedRectCount: 3,
        expectedDots: 0,
        expectedItems: [
          "September 2026: £99,501",
          "October 2026: £99,800",
          "November 2026, the latest: £100,000",
        ],
      },
      {
        name: "level by pounds (< £100, R7 allows level bars with up delta)",
        points: [rec("2026-09", 4901), rec("2026-10", 4950), rec("2026-11", 5000)],
        expectedRectCount: 3,
        expectedDots: 0,
        expectedItems: [
          "September 2026: £4,901",
          "October 2026: £4,950",
          "November 2026, the latest: £5,000",
        ],
      },
      {
        name: "one month only",
        points: [rec("2026-11", 42_000)],
        expectedRectCount: 1,
        expectedDots: 0,
        expectedItems: ["November 2026, the latest: £42,000"],
      },
      {
        name: "gaps with 1 missed month and 5 missed months (capped at 3 dots)",
        points: [
          rec("2026-01", 1000),
          carried("2026-02", 1000),
          carried("2026-03", 1000),
          carried("2026-04", 1000),
          carried("2026-05", 1000),
          carried("2026-06", 1000),
          rec("2026-07", 2000),
          carried("2026-08", 2000),
          rec("2026-09", 3000),
        ],
        expectedRectCount: 3,
        expectedDots: 4,
        expectedItems: [
          "January 2026: £1,000",
          "No check-ins from February 2026 to June 2026",
          "July 2026: £2,000",
          "No check-in for August 2026",
          "September 2026, the latest: £3,000",
        ],
      },
      {
        name: "with today unchanged (Same as -> equal last two bars)",
        points: [rec("2026-10", 630_000), rec("2026-11", 641_700)],
        now: { month: "2026-12", netWorth: 641_700 },
        expectedRectCount: 3,
        expectedDots: 0,
        expectedItems: ["October 2026: £630,000", "November 2026: £641,700", "Today: £641,700"],
      },
      {
        name: "with today risen",
        points: [rec("2026-10", 630_000), rec("2026-11", 641_700)],
        now: { month: "2026-12", netWorth: 650_000 },
        expectedRectCount: 3,
        expectedDots: 0,
        expectedItems: ["October 2026: £630,000", "November 2026: £641,700", "Today: £650,000"],
      },
      {
        name: "with today fallen",
        points: [rec("2026-10", 630_000), rec("2026-11", 641_700)],
        now: { month: "2026-12", netWorth: 635_000 },
        expectedRectCount: 3,
        expectedDots: 0,
        expectedItems: ["October 2026: £630,000", "November 2026: £641,700", "Today: £635,000"],
      },
      {
        name: "without today when this month is checked in",
        points: [rec("2026-10", 630_000), rec("2026-11", 641_700), rec("2026-12", 645_000)],
        now: { month: "2026-12", netWorth: 645_000 },
        expectedRectCount: 3,
        expectedDots: 0,
        expectedItems: [
          "October 2026: £630,000",
          "November 2026: £641,700",
          "December 2026, the latest: £645,000",
        ],
      },
      {
        name: "zero-line crossing with gap",
        points: [
          rec("2026-07", -1000),
          carried("2026-08", -1000),
          rec("2026-09", 1000),
          rec("2026-10", 3000),
        ],
        expectedRectCount: 3,
        expectedDots: 1,
        expectedItems: [
          "July 2026: minus £1,000",
          "No check-in for August 2026",
          "September 2026: £1,000",
          "October 2026, the latest: £3,000",
        ],
      },
      {
        name: "all negative",
        points: [rec("2026-09", -4000), rec("2026-10", -2000), rec("2026-11", -1000)],
        expectedRectCount: 3,
        expectedDots: 0,
        expectedItems: [
          "September 2026: minus £4,000",
          "October 2026: minus £2,000",
          "November 2026, the latest: minus £1,000",
        ],
      },
      {
        name: "all negative falling",
        points: [rec("2026-09", -1000), rec("2026-10", -2000), rec("2026-11", -4000)],
        expectedRectCount: 3,
        expectedDots: 0,
        expectedItems: [
          "September 2026: minus £1,000",
          "October 2026: minus £2,000",
          "November 2026, the latest: minus £4,000",
        ],
      },
      {
        name: "month at exactly zero",
        points: [rec("2026-09", 0), rec("2026-10", 1000), rec("2026-11", 2000)],
        expectedRectCount: 2,
        expectedDots: 0,
        expectedItems: [
          "September 2026: £0",
          "October 2026: £1,000",
          "November 2026, the latest: £2,000",
        ],
      },
    ];

    it.each(cases)(
      "$name",
      ({ points, now = null, expectedRectCount, expectedDots, expectedItems }) => {
        const trend = trendOf(points, { now });
        const { container } = render(<NetWorthTrendBars trend={trend} />);

        const bars = rects(container);
        const dots = gapDots(container);
        const listItems = screen.getAllByRole("listitem").map((li) => li.textContent);

        expect(bars).toHaveLength(expectedRectCount);
        expect(dots).toHaveLength(expectedDots);
        expect(listItems).toEqual(expectedItems);

        // Today appears last if and only if data-today="true" is on the final bar.
        const hasTodayItem = listItems.at(-1)?.startsWith("Today:") ?? false;
        expect(hasTodayItem).toBe(trend.today !== null);
        expect(bars.at(-1)?.dataset.today).toBe(trend.today ? "true" : "false");

        // Zero-line dots sit directly on the zero line.
        const zeroY = container.querySelector("[data-zero-line]")?.getAttribute("y1");
        if (trend.scale === "zero-line") {
          for (const dot of dots) {
            expect(dot.getAttribute("cy")).toBe(zeroY);
          }
        }

        // Check agreement between the delta sentence and the last two drawn bars.
        const checkIns = trend.bars.filter((b) => !b.isToday);
        const currentMonth = trend.today
          ? trend.today.month
          : (checkIns.at(-1)?.month ?? "2026-11");
        const currentValue = trend.today
          ? trend.today.netWorth
          : (checkIns.at(-1)?.netWorth ?? null);
        const priorBar = trend.today ? checkIns.at(-1) : checkIns.at(-2);
        const delta = netWorthDelta(
          currentValue,
          priorBar ? { month: priorBar.month, netWorth: priorBar.netWorth } : null,
          currentMonth,
        );

        if (bars.length >= 2 && delta) {
          const prevBar = bars.at(-2);
          const lastBar = bars.at(-1);
          if (delta.direction === "flat") {
            expect(delta.text).toMatch(/^Same as /);
            expect(lastBar.getAttribute("height")).toBe(prevBar.getAttribute("height"));
            expect(lastBar.getAttribute("y")).toBe(prevBar.getAttribute("y"));
          } else if (!trend.level) {
            expect(delta.text).toMatch(/ since /);
            const zero = Number(zeroY);
            const tipY = (bar: SVGRectElement) => {
              const y = Number(bar.getAttribute("y"));
              const h = Number(bar.getAttribute("height"));
              return y < zero ? y : y + h;
            };
            const prevTip = tipY(prevBar);
            const lastTip = tipY(lastBar);
            if (delta.direction === "up") {
              expect(lastTip).toBeLessThan(prevTip);
              if (prevTip < zero) {
                expect(Number(lastBar.getAttribute("height"))).toBeGreaterThan(
                  Number(prevBar.getAttribute("height")),
                );
              }
            } else {
              expect(delta.direction).toBe("down");
              expect(lastTip).toBeGreaterThan(prevTip);
              if (lastTip < zero) {
                expect(Number(lastBar.getAttribute("height"))).toBeLessThan(
                  Number(prevBar.getAttribute("height")),
                );
              }
            }
          } else {
            // Under R7, level bars stay equal even when the sentence names a small change.
            expect(lastBar.getAttribute("height")).toBe(prevBar.getAttribute("height"));
          }
        }
      },
    );
  });

  describe("reading any bar without hover (C8, A3, A4)", () => {
    it("shows a pointed bar's month and figure and lifts it to full ink, then clears on leaving", () => {
      const { container } = render(<NetWorthTrendBars trend={three()} />);
      expect(readout()).toBeNull();
      fireEvent.pointerOver(hit(container, "2026-10"), { pointerType: "mouse" });
      expect(readout()?.textContent).toBe("October 2026: -£2,500");
      expect(readout()?.getAttribute("aria-hidden")).toBe("true");
      expect(bar(container, "2026-10")?.getAttribute("opacity")).toBe("1");
      expect(bar(container, "2026-09")?.getAttribute("opacity")).toBe("0.6");
      // No focus ring for a pointer.
      expect(container.querySelector("[data-focus-ring]")).toBeNull();
      fireEvent.pointerOut(screen.getByTestId("net-worth-trend"), {
        pointerType: "mouse",
        relatedTarget: document.body,
      });
      expect(readout()).toBeNull();
      expect(bar(container, "2026-10")?.getAttribute("opacity")).toBe("0.6");
    });

    it("marks the selected month with its own dot, so it never looks like the latest at rest (H9)", () => {
      const { container } = render(<NetWorthTrendBars trend={three()} />);
      const dots = () => [...container.querySelectorAll("[data-selected-dot]")];
      // At rest no month is selected: the latest bar is solid and nothing carries the dot.
      expect(dots()).toHaveLength(0);
      const restingLatestClass = bar(container, "2026-11")?.getAttribute("class");
      fireEvent.pointerOver(hit(container, "2026-09"), { pointerType: "mouse" });
      expect(dots().map((d) => d.getAttribute("data-selected-dot"))).toEqual(["2026-09"]);
      // The highlight moves: the selected bar takes the latest's full ink, and the latest drops to
      // the earlier months' 60%, so only one bar is highlighted and it carries no dot.
      expect(container.querySelector('[data-selected-dot="2026-11"]')).toBeNull();
      expect(bar(container, "2026-09")?.getAttribute("opacity")).toBe("1");
      expect(bar(container, "2026-11")?.getAttribute("opacity")).toBe("0.6");
      expect(bar(container, "2026-09")?.getAttribute("class")).toBe(restingLatestClass);
      expect(bar(container, "2026-11")?.getAttribute("class")).not.toBe(restingLatestClass);
      // The dot sits above its bar's top, clear of it.
      const top = Number(bar(container, "2026-09")?.getAttribute("y"));
      const dot = dots()[0];
      expect(Number(dot?.getAttribute("cy")) + Number(dot?.getAttribute("r"))).toBeLessThan(top);
      // Selecting the latest month marks it too, unlike its resting look.
      fireEvent.pointerOver(hit(container, "2026-11"), { pointerType: "mouse" });
      expect(dots().map((d) => d.getAttribute("data-selected-dot"))).toEqual(["2026-11"]);
    });

    it("keeps a tapped bar's figure after the finger lifts, until a tap elsewhere", () => {
      const { container } = render(
        <div>
          <NetWorthTrendBars trend={three()} />
          <button type="button">Elsewhere</button>
        </div>,
      );
      // A touch pointerenter alone does not show (the tap's click does).
      fireEvent.pointerOver(hit(container, "2026-09"), { pointerType: "touch" });
      expect(readout()).toBeNull();
      fireEvent.click(hit(container, "2026-09"));
      expect(readout()?.textContent).toBe("September 2026: £1,000");
      fireEvent.pointerOut(screen.getByTestId("net-worth-trend"), {
        pointerType: "touch",
        relatedTarget: document.body,
      });
      expect(readout()?.textContent).toBe("September 2026: £1,000");
      fireEvent.click(hit(container, "2026-11"));
      expect(readout()?.textContent).toBe("November 2026: £4,000");
      // A tap inside the chart keeps it; a tap anywhere else clears it.
      fireEvent.pointerDown(hit(container, "2026-11"));
      expect(readout()).not.toBeNull();
      fireEvent.pointerDown(screen.getByRole("button", { name: "Elsewhere" }));
      expect(readout()).toBeNull();
    });

    it("clears on Escape without moving the pointer (WCAG 1.4.13)", () => {
      const { container } = render(<NetWorthTrendBars trend={three()} />);
      fireEvent.pointerOver(hit(container, "2026-09"), { pointerType: "mouse" });
      expect(readout()).not.toBeNull();
      fireEvent.keyDown(document, { key: "Escape" });
      expect(readout()).toBeNull();
    });

    it("is one Tab stop on the latest month; arrows, Home and End step through the months", async () => {
      const user = userEvent.setup();
      const { container } = render(<NetWorthTrendBars trend={three()} />);
      expect(items().map((b) => b.getAttribute("tabindex"))).toEqual(["-1", "-1", "0"]);
      await user.tab();
      expect(document.activeElement).toBe(items()[2]);
      expect(readout()?.textContent).toBe("November 2026: £4,000");
      expect(container.querySelectorAll("[data-focus-ring]")).toHaveLength(1);
      await user.keyboard("{ArrowLeft}");
      expect(document.activeElement).toBe(items()[1]);
      expect(readout()?.textContent).toBe("October 2026: -£2,500");
      expect(bar(container, "2026-10")?.getAttribute("opacity")).toBe("1");
      await user.keyboard("{Home}");
      expect(document.activeElement).toBe(items()[0]);
      await user.keyboard("{ArrowLeft}");
      expect(document.activeElement).toBe(items()[0]);
      await user.keyboard("{End}");
      expect(document.activeElement).toBe(items()[2]);
      await user.keyboard("{ArrowRight}");
      expect(document.activeElement).toBe(items()[2]);
      await user.keyboard("{ArrowUp}");
      expect(document.activeElement).toBe(items()[1]);
      // The Tab stop follows the last focused month.
      expect(items().map((b) => b.getAttribute("tabindex"))).toEqual(["-1", "0", "-1"]);
      await user.keyboard("{Escape}");
      expect(readout()).toBeNull();
      // The ring stays on the focused bar, so focus never goes out of sight (A3).
      expect(container.querySelectorAll("[data-focus-ring]")).toHaveLength(1);
      // Enter brings it back.
      await user.keyboard("{Enter}");
      expect(readout()?.textContent).toBe("October 2026: -£2,500");
      await user.tab();
      expect(readout()).toBeNull();
      expect(container.querySelector("[data-focus-ring]")).toBeNull();
    });

    it("skips missed-month lines and reaches today's bar, read as Today", async () => {
      const user = userEvent.setup();
      render(
        <NetWorthTrendBars
          trend={trendOf([rec("2026-08", 1000), carried("2026-09", 1000), rec("2026-10", 1300)], {
            now: { month: "2026-11", netWorth: 1400 },
          })}
        />,
      );
      expect(items().map((b) => b.textContent)).toEqual([
        "August 2026: £1,000",
        "October 2026: £1,300",
        "Today: £1,400",
      ]);
      await user.tab();
      expect(document.activeElement?.textContent).toBe("Today: £1,400");
      expect(readout()?.textContent).toBe("Today: £1,400");
      await user.keyboard("{ArrowLeft}");
      expect(readout()?.textContent).toBe("October 2026: £1,300");
      await user.keyboard("{ArrowLeft}");
      expect(readout()?.textContent).toBe("August 2026: £1,000");
    });

    it("rings a focused month at zero on the zero line, where no bar is drawn", async () => {
      const user = userEvent.setup();
      const { container } = render(
        <NetWorthTrendBars
          trend={trendOf([rec("2026-09", 0), rec("2026-10", 1000), rec("2026-11", 2000)])}
        />,
      );
      await user.tab();
      await user.keyboard("{Home}");
      expect(readout()?.textContent).toBe("September 2026: £0");
      // Zero line at y = 92; ring box from 92 - 1 - 3 = 88, height max(0, 2) + 6 = 8.
      const ring = container.querySelector("[data-focus-ring]");
      expect(ring?.getAttribute("y")).toBe("88");
      expect(ring?.getAttribute("height")).toBe("8");
    });

    it("gives every bar a hit area one slot wide and the full plot tall", () => {
      // 3 slots: step (280 - 36) / 2 = 122; centres 12, 134, 256.
      const { container } = render(<NetWorthTrendBars trend={three()} />);
      const hits = [...container.querySelectorAll("rect[data-hit]")];
      expect(hits.map((r) => [r.getAttribute("x"), r.getAttribute("width")])).toEqual([
        ["-49", "122"],
        ["73", "122"],
        ["195", "122"],
      ]);
      expect(hits.every((r) => r.getAttribute("height") === "100")).toBe(true);
    });

    it("splits a missed month's room between the bars either side, leaving no dead zone", () => {
      // Slots: Aug bar (12), Sep dot (134), Oct bar (256); step 122.
      // Aug: 12 - 61 = -49 to the midpoint (12 + 256) / 2 = 134, width 183.
      // Oct: 134 to 256 + 61 = 317, width 183.
      const { container } = render(
        <NetWorthTrendBars
          trend={trendOf([rec("2026-08", 1000), carried("2026-09", 1000), rec("2026-10", 1300)])}
        />,
      );
      const hits = [...container.querySelectorAll("rect[data-hit]")];
      expect(hits.map((r) => [r.getAttribute("x"), r.getAttribute("width")])).toEqual([
        ["-49", "183"],
        ["134", "183"],
      ]);
    });

    it("keeps the readout while the pointer moves onto it, and clears when it leaves both", () => {
      const { container } = render(<NetWorthTrendBars trend={three()} />);
      fireEvent.pointerOver(hit(container, "2026-09"), { pointerType: "mouse" });
      const shown = readout();
      expect(shown?.textContent).toBe("September 2026: £1,000");
      // From the bar onto the readout: still inside the chart.
      fireEvent.pointerOut(hit(container, "2026-09"), {
        pointerType: "mouse",
        relatedTarget: shown,
      });
      expect(readout()?.textContent).toBe("September 2026: £1,000");
      fireEvent.pointerOut(screen.getByTestId("net-worth-trend-readout"), {
        pointerType: "mouse",
        relatedTarget: document.body,
      });
      expect(readout()).toBeNull();
    });

    it("goes back to the keyboard's month when the pointer leaves", async () => {
      const user = userEvent.setup();
      const { container } = render(<NetWorthTrendBars trend={three()} />);
      await user.tab();
      fireEvent.pointerOver(hit(container, "2026-09"), { pointerType: "mouse" });
      expect(readout()?.textContent).toBe("September 2026: £1,000");
      fireEvent.pointerOut(screen.getByTestId("net-worth-trend"), {
        pointerType: "mouse",
        relatedTarget: document.body,
      });
      expect(readout()?.textContent).toBe("November 2026: £4,000");
    });

    it("prints the readout with the printed figure (with its sign), not the spoken one", () => {
      const [first] = three().bars;
      expect(first && readoutLine({ ...first, netWorth: -6400 })).toBe("September 2026: -£6,400");
    });
  });
});
