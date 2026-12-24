import { act, fireEvent, render, screen } from "@testing-library/react-native";
import type { ComponentProps } from "react";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { HistoryBars } from "./HistoryBars";
import { historyBarsStates } from "./HistoryBars.states";

const hidden = { includeHiddenElements: true };

async function draw(props: ComponentProps<typeof HistoryBars>) {
  await render(
    <ThemeProvider scheme="light">
      <HistoryBars {...props} />
    </ThemeProvider>,
  );
}

const months = (count: number) =>
  Array.from({ length: count }, (_, i) => ({
    id: `2026-${String(i + 1).padStart(2, "0")}`,
    value: i + 1,
    isCurrent: false,
  }));

/** How many amounts a run this long is drawn with, where every one would fit. */
const amountsDrawn = async (count: number) => {
  await draw({ ...historyBarsStates.threeMonths, bars: months(count) });
  await act(async () => {
    await fireEvent(screen.getByTestId("paid-bars-figure", hidden), "layout", {
      nativeEvent: { layout: { width: 1200, height: 120 } },
    });
  });
  const drawn = screen.getAllByTestId(/^paid-bars-value-/, hidden).length;
  await screen.unmount();
  return drawn;
};

describe("HistoryBars", () => {
  it("says the months' total once, on the chart and under it", async () => {
    await draw(historyBarsStates.threeMonths);
    // 1,200.50 + 0 + 800 = 2,000.50.
    const summary =
      "£2,000.50 paid from October 2026 to December 2026. The largest month was October 2026, at £1,200.50.";
    expect(screen.getByRole("image").props.accessibilityLabel).toBe(`Paid each month. ${summary}`);
    expect(screen.getByTestId("paid-summary", hidden)).toHaveTextContent(summary);
    expect(screen.queryByTestId("paid-summary")).toBeNull();
    expect(
      screen.getByText(/One with no paid date counts in the month it was issued/),
    ).toBeOnTheScreen();
  });

  it("lists every month to the penny under Show data", async () => {
    await draw({ ...historyBarsStates.threeMonths, currency: "EUR" });
    await fireEvent.press(screen.getByText("Show data"));
    const rows = screen.getByTestId("paid-rows");
    expect(rows).toHaveTextContent(/October 2026.*€1,200\.50/);
    expect(rows).toHaveTextContent(/November 2026.*€0\.00/);
    expect(rows).toHaveTextContent(/December 2026 so far.*€800\.00/);
  });

  it("names a tax year with no figure and the one not over", async () => {
    await draw(historyBarsStates.taxYears);
    await act(async () => {
      await fireEvent(screen.getByTestId("income-bars-figure", hidden), "layout", {
        // At twice the usual size "2026/27" needs (7 * 8 + 4) * 2 = 120 points for each of four.
        nativeEvent: { layout: { width: 480, height: 120 } },
      });
    });
    expect(screen.getByText("no figure")).toBeOnTheScreen();
    expect(screen.getByText("not over")).toBeOnTheScreen();
    expect(screen.getByTestId("income-bars-value-2026/27", hidden)).toHaveTextContent("£12,500");
    await fireEvent.press(screen.getByText("Show data"));
    expect(screen.getByTestId("income-rows")).toHaveTextContent(/2024\/25.*No figure/);
  });

  it("names every bar up to six, and only the ends of seven", async () => {
    expect(await amountsDrawn(6)).toBe(6);
    expect(await amountsDrawn(7)).toBe(2);
  });

  it("is not on the page while there is nothing to draw", async () => {
    await draw({ ...historyBarsStates.threeMonths, bars: [] });
    expect(screen.toJSON()).toBeNull();
  });
});
