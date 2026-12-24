import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { YearBars } from "./YearBars";
import { yearBarsStates } from "./YearBars.states";

describe("YearBars", () => {
  it("names each year under its net worth, and the month this year stops at", async () => {
    await render(
      <ThemeProvider scheme="light">
        <YearBars {...yearBarsStates.eitherSideOfZero} testID="y" />
      </ThemeProvider>,
    );
    await act(async () => {
      await fireEvent(
        screen.getByTestId("y-figure", { includeHiddenElements: true }),
        "layout",
        // At twice the usual size "-£1,000" needs (7 * 8 + 4) * 2 = 120 points for each year.
        { nativeEvent: { layout: { width: 390, height: 120 } } },
      );
    });
    expect(screen.getByTestId("y-value-2024", { includeHiddenElements: true })).toHaveTextContent(
      "-£1,000",
    );
    expect(screen.getByText("2025")).toBeOnTheScreen();
    expect(screen.getByText("to Feb")).toBeOnTheScreen();
  });
});
