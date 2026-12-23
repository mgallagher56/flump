import { CHART_INK, chartColor, ChartFigure } from "@repo/ui";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import {
  endDotProps,
  endLabelDy,
  MonthDot,
  monthDots,
  MonthLinePlot,
  monthTicks,
  plotMonthTitle,
  yTicks,
} from "./MonthLinePlot";

vi.mock("recharts", async () => {
  const actual = await vi.importActual("recharts");
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children: React.ReactNode }) => (
      <div style={{ width: 400, height: 200 }}>{children}</div>
    ),
  };
});

const points = [
  { month: "2026-08", label: "Aug 26", netWorth: 1000, recorded: 1000 },
  { month: "2026-09", label: "Sep 26", netWorth: 1100, recorded: 1100 },
  { month: "2026-10", label: "Oct 26", netWorth: 1300, recorded: null },
];

describe("MonthLinePlot", () => {
  it("draws inside a ChartFigure with the given id as id and test id", () => {
    render(
      <ChartFigure minPoints={2} pointCount={3} summary="Balance." title="Balance history">
        <MonthLinePlot id="balance-plot" points={points} valueName="Balance" />
      </ChartFigure>,
    );
    const plot = screen.getByTestId("balance-plot");
    expect(plot.id).toBe("balance-plot");
  });

  it("defaults to the net worth history id", () => {
    render(
      <ChartFigure minPoints={2} pointCount={3} summary="Net worth." title="Net worth over time">
        <MonthLinePlot points={points} />
      </ChartFigure>,
    );
    expect(screen.getByTestId("net-worth-history-chart")).toBeDefined();
  });

  it("spaces x ticks evenly from the last month, at most the tick limit", () => {
    const seven = ["May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov"];
    expect(monthTicks(seven, 6)).toEqual(["May", "Jul", "Sep", "Nov"]);
    expect(monthTicks(seven.slice(1), 6)).toEqual(seven.slice(1));
    expect(
      monthTicks(
        Array.from({ length: 13 }, (_, i) => i),
        6,
      ),
    ).toEqual([0, 3, 6, 9, 12]);
  });

  it("puts y ticks on round steps inside the domain", () => {
    expect(yTicks([210_000, 236_000])).toEqual([210_000, 220_000, 230_000]);
    expect(yTicks([0, 20_000])).toEqual([0, 5000, 10_000, 15_000, 20_000]);
    expect(yTicks([-10_000, 10_000])).toEqual([-10_000, -5000, 0, 5000, 10_000]);
    expect(yTicks([5, 5])).toEqual([5]);
  });
});

describe("endLabelDy", () => {
  const dot = { x: 500, y: 100 };
  it("keeps the default offset when the line rises into the end point", () => {
    // Pixel y grows downwards: the earlier point is lower on screen.
    expect(endLabelDy(dot, [{ x: 400, y: 150 }, dot], 80, -14)).toBe(-14);
  });

  it("puts the label under a line that comes down into the end point, not beside the peak", () => {
    // Above, it would have to clear the line 32px up. Under: the 8px gap and the text's height.
    expect(endLabelDy(dot, [{ x: 400, y: 60 }, dot], 80, -14)).toBe(22);
  });

  it("clears the lowest point of the line within the label's span", () => {
    const line = [{ x: 420, y: 90 }, { x: 440, y: 120 }, { x: 470, y: 60 }, dot];
    expect(endLabelDy(dot, line, 70, -14)).toBe(42);
  });

  it("lifts the label clear of the line when the plot's floor leaves no room under it", () => {
    // 80px left of the dot the line is 40 * 80 / 100 = 32px above it, plus the 8px gap.
    expect(endLabelDy(dot, [{ x: 400, y: 60 }, dot], 80, -14, 110)).toBeCloseTo(-40);
    const line = [{ x: 300, y: 100 }, { x: 440, y: 50 }, dot];
    expect(endLabelDy(dot, line, 100, -14, 110)).toBe(-58);
  });
});

/** Months of which only the second had no check-in. */
const months = (count: number) =>
  Array.from({ length: count }, (_, i) => ({ recorded: i === 1 ? null : i }));

/** How many dots one month draws. */
const dots = (recorded: number | null) =>
  render(
    <svg aria-hidden="true">
      <MonthDot cx={10} cy={20} payload={{ recorded }} color="primary" radius={4} />
    </svg>,
  ).container.querySelectorAll("circle").length;

describe("monthDots", () => {
  it("draws no dots when every month had a check-in, so there is nothing to tell apart", () => {
    expect(monthDots([{ recorded: 1 }, { recorded: 2 }], "primary", 4)).toBe(false);
    // Only the last month is not recorded: its own open dot says so.
    expect(monthDots([{ recorded: 1 }, { recorded: null }], "primary", 4)).toBe(false);
  });

  it("halves the dots past two years of months", () => {
    expect(monthDots(months(24), "primary", 4)).toMatchObject({ props: { radius: 4 } });
    expect(monthDots(months(25), "primary", 4)).toMatchObject({ props: { radius: 2 } });
  });
});

describe("MonthDot", () => {
  it("marks a month with a check-in, at £0 too, and not a carried one", () => {
    expect(dots(1)).toBe(1);
    expect(dots(0)).toBe(1);
    expect(dots(null)).toBe(0);
  });
});

describe("endDotProps", () => {
  it("is filled for a recorded month and open for one that is not", () => {
    expect(endDotProps(true, "primary")).toMatchObject({
      fill: chartColor("primary"),
      stroke: CHART_INK.surface,
    });
    expect(endDotProps(false, "primary")).toMatchObject({
      fill: CHART_INK.surface,
      stroke: chartColor("primary"),
    });
  });
});

describe("plotMonthTitle", () => {
  it("says when a month was carried forward", () => {
    expect(plotMonthTitle(points, "Aug 26")).toBe("Aug 26");
    expect(plotMonthTitle(points, "Oct 26")).toBe("Oct 26, carried forward");
  });
});
