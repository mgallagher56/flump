import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { ForecastChart } from "./ForecastChart";
import { forecastChartStates } from "./ForecastChart.states";

/** Draws 312 wide: 300 of plot inside the 6 point inset, 100 between months for four months. */
async function draw(props: Parameters<typeof ForecastChart>[0], width = 312) {
  await render(
    <ThemeProvider scheme="light">
      <ForecastChart {...props} testID="f" />
    </ThemeProvider>,
  );
  await act(async () => {
    await fireEvent(screen.getByTestId("f-figure"), "layout", {
      nativeEvent: { layout: { width, height: 120 } },
    });
  });
}

const hidden = { includeHiddenElements: true } as const;
const part = (id: string) => screen.getByTestId(`f-${id}`, hidden).props;

describe("ForecastChart", () => {
  it("is one image named by its title and summary, then a key naming both lines", async () => {
    await draw(forecastChartStates.aboveEstimate);
    expect(screen.getByTestId("f-figure").props.accessibilityLabel).toBe(
      "Recorded net worth against the estimate. In November 2026 your recorded net worth was £1,400 and the estimate was £1,300.",
    );
    expect(screen.getByTestId("f-key").props.accessibilityLabel).toBe(
      "Lines on the chart: Recorded, Estimate",
    );
  });

  it("draws both lines on one scale: the estimate dashed, the recorded solid", async () => {
    await draw(forecastChartStates.aboveEstimate);
    // Values run 1,000 to 1,400 over the 108 points inside the inset: 1,000 at y 114, 1,400 at y 6,
    // 1,300 at 6 + (100 / 400) * 108 = 33.
    expect(part("estimate-0").y1).toBeCloseTo(114);
    expect(part("estimate-2").y2).toBeCloseTo(33);
    expect(part("estimate-0").strokeDasharray).toEqual(["6", "4"]);
    expect(part("recorded-2").y2).toBeCloseTo(6);
    expect(part("recorded-2").strokeDasharray).toBeUndefined();
    // Months 100 apart from x 6.
    expect(part("marker-3").cx).toBeCloseTo(306);
    // Each marker is ringed in the card surface, as web's.
    expect(part("marker-3").strokeWidth).toBe(1);
  });

  it("leaves a gap and no marker where a month has no check-in", async () => {
    await draw(forecastChartStates.aboveEstimate);
    expect(screen.queryByTestId("f-recorded-0", hidden)).toBeNull();
    expect(screen.queryByTestId("f-recorded-1", hidden)).toBeNull();
    expect(screen.queryByTestId("f-marker-1", hidden)).toBeNull();
    expect(part("marker-0").cy).toBeCloseTo(114);
    // The estimate runs on through the gap.
    expect(part("estimate-1").x1).toBeCloseTo(106);
  });

  it("puts flat lines in the middle", async () => {
    await draw(forecastChartStates.flat);
    expect(part("estimate-0").y1).toBeCloseTo(60);
    expect(part("marker-1").cy).toBeCloseTo(60);
  });
});
