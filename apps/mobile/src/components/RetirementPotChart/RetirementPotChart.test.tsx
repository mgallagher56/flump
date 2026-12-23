import { act, fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { viewStyle } from "../../testing/styles";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { RetirementPotChart } from "./RetirementPotChart";
import type { RetirementPotChartProps } from "./RetirementPotChart";
import { retirementPotChartStates } from "./RetirementPotChart.states";

/** Made up for the test: three years, the lower case falling short of what was paid in by year 2. */
const POINTS: RetirementPotChartProps["points"] = [
  { age: 63, yearIndex: 0, potGbp: { lower: 1000, middle: 1000, higher: 1000 }, paidInGbp: 1000 },
  { age: 64, yearIndex: 1, potGbp: { lower: 1480, middle: 2040, higher: 2100 }, paidInGbp: 1500 },
  { age: 65, yearIndex: 2, potGbp: { lower: 2550, middle: 3123, higher: 3300 }, paidInGbp: 2600 },
];

const draw = (props: RetirementPotChartProps) =>
  render(
    <ThemeProvider scheme="light">
      <RetirementPotChart {...props} />
    </ThemeProvider>,
  );
const showData = () => userEvent.setup().press(screen.getByText("Show data"));

describe("RetirementPotChart", () => {
  it("one series with web's title, summary and the last figure as an estimate", async () => {
    await draw({ points: POINTS, growthCase: "middle" });
    // 3,123 to three significant figures is 3,120.
    const summary = "Reaches ~£3,120 at retirement, in today's prices.";
    expect(screen.getByText(summary, { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText("Pot each year", { includeHiddenElements: true })).toBeTruthy();
    // A screen reader meets one image, named by the title and the summary.
    expect(screen.getByLabelText(`Pot each year. ${summary}`)).toBeOnTheScreen();
    expect(
      screen.getByTestId("retirement-pot-chart-figure-end-label", { includeHiddenElements: true }),
    ).toHaveTextContent("~£3,120");
    expect(screen.queryByTestId("retirement-pot-chart-table")).toBeNull();
  });

  it("Show data: today's row exact, later years rounded, growth never below £0", async () => {
    await draw({ points: POINTS, growthCase: "lower" });
    await showData();
    expect(screen.getByText("Estimated pots by age, in today's prices")).toBeOnTheScreen();
    // Today: a saved figure, exact: £1,000 pot, £1,000 paid in, £0 growth.
    expect(screen.getByLabelText("Estimated pot, £1,000")).toBeOnTheScreen();
    expect(screen.getByLabelText("Paid in, £1,000")).toBeOnTheScreen();
    expect(screen.getByLabelText("Growth, £0")).toBeOnTheScreen();
    // Age 64, lower case: 1,480 pot is below 1,500 paid in, so growth is £0, never -£20.
    expect(screen.getByLabelText("Estimated pot, ~£1,480")).toBeOnTheScreen();
    expect(screen.getAllByLabelText("Growth, ~£0")).toHaveLength(2);
    expect(screen.queryByText(/-£20/)).toBeNull();
    // Each age is its own block, named by web's "Age" column.
    expect(screen.getByText("Age 65")).toBeOnTheScreen();
  });

  it.each([
    [true, 200],
    [false, 120],
  ])("grow %s: 800 points wide the chart is %i high", async (grow, height) => {
    // With grow a quarter of 800 is 200, the most; without it, the phone's 120.
    await draw({ points: POINTS, growthCase: "middle", grow });
    const figure = screen.getByTestId("retirement-pot-chart-figure");
    await act(async () => {
      await fireEvent(figure, "layout", { nativeEvent: { layout: { width: 800, height: 120 } } });
    });
    const drawing = screen.getByTestId("retirement-pot-chart-figure-drawing", {
      includeHiddenElements: true,
    });
    expect(viewStyle(drawing.props.style).height).toBe(height);
  });

  it("the states are the engine's pot for the sample household", () => {
    const { middle } = retirementPotChartStates;
    // Born 1982, 44 in 2026, retiring at 65: one point a year from 44 to 65 is 22 points.
    expect(middle.points).toHaveLength(22);
    expect(middle.points[0]?.age).toBe(44);
    expect(middle.points.at(-1)?.age).toBe(65);
  });
});
