import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { asElement } from "../../testing/hostTree";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { PayLineChart } from "./PayLineChart";
import type { PayLineChartProps } from "./PayLineChart";
import { payLineChartStates } from "./PayLineChart.states";

const HIDDEN = { includeHiddenElements: true } as const;

async function draw(props: PayLineChartProps, { width = 560, textScale = 1.4 } = {}) {
  await render(
    <ThemeProvider scheme="light" textScale={textScale}>
      <PayLineChart {...props} />
    </ThemeProvider>,
  );
  const plot = asElement(screen.getByTestId("pay-line-panel", HIDDEN).children.at(-1));
  if (!plot) {
    throw new Error("the panel has no plot");
  }
  await act(async () => {
    await fireEvent(plot, "layout", { nativeEvent: { layout: { width, height: 0 } } });
  });
}

describe("PayLineChart", () => {
  it("is one image that says each pay and when it began", async () => {
    await draw(payLineChartStates.threeSalaries);
    const chart = screen.getByTestId("pay-line").props;
    expect(chart.accessibilityRole).toBe("image");
    expect(chart.accessibilityLabel).toBe(
      "Your pay over time. £36,000 a year from April 2022, £41,000 a year from April 2024, £45,000 a year from April 2026",
    );
  });

  it("steps along at each pay and straight up to the next, naming the two ends", async () => {
    await draw(payLineChartStates.threeSalaries);
    const corners = (
      String(screen.getByTestId("pay-line-steps", HIDDEN).props.d).match(/[\d.]+ [\d.]+/g) ?? []
    ).map((corner) => corner.split(" ").map(Number));
    // April 2022 to December 2026 is 56 months of 560 points; April 2024 is 24 in, April 2026 48.
    expect(corners.map(([x]) => x)).toEqual([0, 240, 240, 480, 480, 560]);
    corners.slice(1).forEach(([x, y], i) => {
      const [beforeX, beforeY] = corners[i] ?? [];
      expect(x === beforeX || y === beforeY).toBe(true);
    });
    expect(screen.getByTestId("pay-line-amount-0", HIDDEN)).toHaveTextContent("£36,000");
    expect(screen.getByTestId("pay-line-amount-1", HIDDEN)).toHaveTextContent("£45,000");
    expect(screen.queryByText("£41,000", HIDDEN)).toBeNull();
  });

  it("keeps the first month and now on a narrow phone at the largest text", async () => {
    await draw(payLineChartStates.lessThanBefore, { width: 280, textScale: 2.8 });
    expect(screen.getByText("Now", HIDDEN)).toBeOnTheScreen();
    expect(screen.getByTestId("pay-line-amount-1", HIDDEN)).toHaveTextContent("£32,000");
  });
});
