import { ChartFigure } from "@repo/ui";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { endLabelDy, MonthLinePlot, monthTicks, yTicks } from "./MonthLinePlot";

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
  { month: "2026-08", label: "Aug 26", netWorth: 1000, recorded: 1000, carried: null },
  { month: "2026-09", label: "Sep 26", netWorth: 1100, recorded: 1100, carried: 1100 },
  { month: "2026-10", label: "Oct 26", netWorth: 1300, recorded: null, carried: 1300 },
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
