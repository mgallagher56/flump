import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { YearBars } from "./YearBars";
import { yearBarsStates } from "./YearBars.states";

const hidden = { includeHiddenElements: true };

/** Draws the bars 300 points wide, or as wide as asked. */
async function draw(props: Parameters<typeof YearBars>[0], width = 300) {
  await render(
    <ThemeProvider scheme="light">
      <YearBars {...props} testID="y" />
    </ThemeProvider>,
  );
  await act(async () => {
    await fireEvent(screen.getByTestId("y-figure", { includeHiddenElements: true }), "layout", {
      nativeEvent: { layout: { width, height: 120 } },
    });
  });
}
const drawn = (id: string) => screen.getByTestId(id, { includeHiddenElements: true }).props;

describe("YearBars", () => {
  it("starts every bar at zero, one below it hanging down, all in one colour", async () => {
    await draw(yearBarsStates.eitherSideOfZero);
    // From -1,000 to 3,000 over 120 points: £1,000 is 30 high and zero sits at y 90.
    expect(drawn("y-bar-2024").y).toBeCloseTo(90);
    expect(drawn("y-bar-2024").height).toBeCloseTo(30);
    expect(drawn("y-bar-2025").y).toBeCloseTo(60);
    expect(drawn("y-bar-2025").height).toBeCloseTo(30);
    expect(drawn("y-bar-2026").y).toBeCloseTo(0);
    expect(drawn("y-bar-2026").height).toBeCloseTo(90);
    expect(drawn("y-bar-2024").fill).toEqual(drawn("y-bar-2026").fill);
    expect(drawn("y-zero")).toBeDefined();
  });

  it("writes each year's amount, whole where there is room, and where this year stops", async () => {
    await draw(yearBarsStates.eitherSideOfZero);
    // The test phone's text is twice the usual size, so "-£1,000" needs (7 * 8 + 4) * 2 = 120
    // points: three years over 300 give 100 each, over 390 give 130.
    expect(screen.getByTestId("y-value-2024", hidden)).toHaveTextContent("-£1k");
    await screen.unmount();
    await draw(yearBarsStates.eitherSideOfZero, 390);
    expect(screen.getByTestId("y-value-2024", hidden)).toHaveTextContent("-£1,000");
    expect(screen.getByTestId("y-value-2026", hidden)).toHaveTextContent("£3,000");
    expect(screen.getByText("to Feb")).toBeOnTheScreen();
  });

  it("names only the ends of even three years when large text leaves no room", async () => {
    // "-£1k" needs (4 * 8 + 4) * 2 = 72 points at twice the text size; 210 over three gives 70.
    await draw(yearBarsStates.eitherSideOfZero, 210);
    expect(screen.queryByTestId("y-value-2025", hidden)).toBeNull();
    expect(screen.getByTestId("y-value-2026", hidden)).toHaveTextContent("£3,000");
  });

  it("is one image to a screen reader, and names only the ends of a long run", async () => {
    await draw(yearBarsStates.manyYears);
    expect(screen.getByRole("image").props.accessibilityLabel).toBe(
      "Net worth by year. Your net worth in the last month recorded each year.",
    );
    expect(screen.getByText("2018")).toBeOnTheScreen();
    expect(screen.getByText("2026")).toBeOnTheScreen();
    expect(screen.queryByText("2022")).toBeNull();
    // Their amounts are under them, whole, where no other bar is in the way.
    expect(screen.getByTestId("y-value-2018", hidden)).toHaveTextContent("£1,250");
    expect(screen.getByTestId("y-value-2026", hidden)).toHaveTextContent("£11,250");
    expect(screen.queryByTestId("y-value-2022", hidden)).toBeNull();
  });
});
