import { light } from "@flump/tokens/native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { processColor } from "react-native";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { MonthStackedBars } from "./MonthStackedBars";
import { monthStackedBarsStates } from "./MonthStackedBars.states";

/** Draws the bars 300 points wide: 100 a month for three months, each bar 70 wide. */
async function draw(props: Parameters<typeof MonthStackedBars>[0], width = 300) {
  await render(
    <ThemeProvider scheme="light">
      <MonthStackedBars {...props} testID="b" />
    </ThemeProvider>,
  );
  await act(async () => {
    await fireEvent(screen.getByTestId("b-figure"), "layout", {
      nativeEvent: { layout: { width, height: 120 } },
    });
  });
}

const bar = (month: number, key: string) =>
  screen.getByTestId(`b-bar-${month}-${key}`, { includeHiddenElements: true }).props;

describe("MonthStackedBars", () => {
  it("is one image named by its title and summary, then a key naming every series", async () => {
    await draw(monthStackedBarsStates.holdings);
    const figure = screen.getByTestId("b-figure");
    expect(figure.props.accessibilityRole).toBe("image");
    expect(figure.props.accessibilityLabel).toBe(
      "What you own by month. The largest share is in pensions (60%). Months with no check-in show as dashed bars.",
    );
    expect(screen.getByTestId("b-key").props.accessibilityLabel).toBe(
      "What you own: chart key: Cash, Pensions, Everything else",
    );
  });

  it("stacks each month from the bottom on one scale from zero", async () => {
    await draw(monthStackedBarsStates.holdings);
    // The tallest stack is November's 3,000 + 6,000 + 1,000 = 10,000, drawn the full 120 high.
    // Its cash sits at the bottom: 3,000 / 10,000 * 120 = 36 high, from y 84 to 120.
    expect(bar(2, "cash").height).toBeCloseTo(36);
    expect(bar(2, "cash").y).toBeCloseTo(84);
    // Pensions above it: 6,000 / 10,000 * 120 = 72 high, from y 12; the rest 12 high from y 0.
    expect(bar(2, "pensions").y).toBeCloseTo(12);
    expect(bar(2, "rest").y).toBeCloseTo(0);
    // September's 9,000 stack is 108 high: its top is at 120 - 108 = 12.
    expect(bar(0, "rest").y).toBeCloseTo(12);
    // Each 100 point slot holds a 70 point bar, centred: x 15 in the first, 215 in the third.
    expect(bar(0, "cash").x).toBeCloseTo(15);
    expect(bar(2, "cash").x).toBeCloseTo(215);
    expect(bar(0, "cash").width).toBeCloseTo(70);
  });

  it("draws a carried month lighter with a dashed edge, a recorded one solid, in the series colour", async () => {
    await draw(monthStackedBarsStates.holdings);
    expect(bar(1, "cash").strokeDasharray).toEqual(["4", "3"]);
    expect(bar(1, "cash").fillOpacity).toBe(0.3);
    expect(bar(0, "cash").strokeDasharray).toBeUndefined();
    expect(bar(0, "cash").fillOpacity).toBe(0.85);
    expect(bar(0, "cash").fill).toEqual({
      type: 0,
      payload: processColor(light.colors["chart.series4"]),
    });
  });

  it("draws nothing for a series at zero in a month", async () => {
    await draw({
      ...monthStackedBarsStates.debts,
      chart: {
        ...monthStackedBarsStates.debts.chart,
        months: [{ month: "2026-09", carried: false, values: { debts: 0, mortgages: 100 } }],
      },
    });
    expect(screen.queryByTestId("b-bar-0-debts", { includeHiddenElements: true })).toBeNull();
    expect(bar(0, "mortgages").height).toBeCloseTo(120);
  });
});
