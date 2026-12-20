import { render, screen, userEvent } from "@testing-library/react-native";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { ForecastComparison } from "./ForecastComparison";
import { forecastComparisonStates } from "./ForecastComparison.states";

async function show() {
  await render(
    <ThemeProvider scheme="light">
      <ForecastComparison {...forecastComparisonStates.savings} testID="f" />
    </ThemeProvider>,
  );
}

describe("ForecastComparison", () => {
  it("sets the latest recorded month against the estimate from the default start month", async () => {
    await show();
    // From January: savings 1,000 + 3 x £100 = 1,300, current account flat at 500: 1,800.
    // April recorded 1,350 + 500 = 1,850, so the difference is £50.
    expect(screen.getByTestId("f-start")).toHaveTextContent(/January 2026/);
    expect(screen.getByTestId("f-difference")).toHaveTextContent("£50");
    expect(screen.getByTestId("f-note")).toHaveTextContent(
      "Your recorded net worth was £50 different from the estimate in April 2026. 1 account stays flat because the estimate has no saved rate or payment it can use for it.",
    );
    expect(screen.getByTestId("f-chart-figure").props.accessibilityLabel).toBe(
      "Recorded net worth against the estimate. In April 2026 your recorded net worth was £1,850 and the estimate was £1,800.",
    );
    expect(
      screen.getByText(/uses today's saved rates and payments for past months too/),
    ).toBeOnTheScreen();
    expect(screen.getByTestId("f-notice")).toBeOnTheScreen();
  });

  it("offers recorded months with a later one, and words the other side alike", async () => {
    await show();
    const user = userEvent.setup();
    await user.press(screen.getByTestId("f-start"));
    expect(screen.getByTestId("f-start-option-2026-01")).toBeOnTheScreen();
    expect(screen.queryByTestId("f-start-option-2026-04")).toBeNull();
    await user.press(screen.getByTestId("f-start-option-2026-03"));
    // From March: 1,300 + £100 = 1,400 plus 500 is 1,900 against 1,850 recorded: £50 the other
    // way, in the same words (R1).
    expect(screen.getByTestId("f-difference")).toHaveTextContent("£50");
    expect(screen.getByTestId("f-chart-figure").props.accessibilityLabel).toBe(
      "Recorded net worth against the estimate. In April 2026 your recorded net worth was £1,850 and the estimate was £1,900.",
    );
  });

  it("lists every month from the start behind Show data, a skipped month not recorded", async () => {
    await show();
    await userEvent.setup().press(screen.getByTestId("f-data-toggle"));
    // February has no check-in: the estimate 1,100 + 500 = 1,600 shows, the recorded figure not.
    expect(screen.getByTestId("f-months-row-2026-02").props.accessibilityLabel).toBe(
      "February 2026, Not recorded, Estimate £1,600",
    );
    expect(screen.getByTestId("f-months-row-2026-04").props.accessibilityLabel).toBe(
      "April 2026, £1,850, Estimate £1,800, Recorded minus estimate: £50",
    );
  });
});
