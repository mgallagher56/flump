import { light } from "@flump/tokens/native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { processColor } from "react-native";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { MonthPanels } from "./MonthPanels";
import { monthPanelsStates } from "./MonthPanels.states";

/** Draws the panels 212 points wide: 200 of plot inside the 6 point inset on each side. */
async function draw(props: Parameters<typeof MonthPanels>[0]) {
  await render(
    <ThemeProvider scheme="light">
      <MonthPanels {...props} testID="p" />
    </ThemeProvider>,
  );
  await act(async () => {
    await fireEvent(screen.getByTestId("p"), "layout", {
      nativeEvent: { layout: { width: 212, height: 400 } },
    });
  });
}
const drawn = (id: string) => screen.queryByTestId(id, { includeHiddenElements: true });

describe("MonthPanels", () => {
  it("is one image that says the title, the summary and each group's amounts", async () => {
    await draw(monthPanelsStates.holdings);
    const image = screen.getByRole("image");
    expect(image.props.accessibilityLabel).toBe(
      "What you own by month. The largest share is in pensions (60%). Filled dots mark months with a check-in. Pensions, £6,000 from £6,000. Savings, £3,000 from £2,000. Everything else, £1,000 from £1,000",
    );
  });

  it("gives each group its own scale and colour, so a small one can be read by a large one", async () => {
    await draw(monthPanelsStates.debts);
    // Debts fall 2,000 to 1,000: the full 60 points (72 less two 6 point insets), y 6 to 66.
    const debts = drawn("p-debts-segment-0")?.props;
    expect([debts?.y1, debts?.y2]).toEqual([6, 66]);
    expect(debts?.stroke.payload).toBe(processColor(light.colors["chart.debt"]));
    // Mortgages fall 500 of 180,000, under 5%: the panel spans 5% of 180,000 = 9,000 round the
    // middle, so 500 is 500 / 9,000 of 60 points = 3.33, round y 36.
    const mortgages = drawn("p-mortgages-segment-0")?.props;
    expect(mortgages?.y1).toBeCloseTo(36 - 3.333 / 2, 2);
    expect(mortgages?.y2).toBeCloseTo(36 + 3.333 / 2, 2);
  });

  it("dots the months with a check-in and names the first and last month", async () => {
    await draw(monthPanelsStates.holdings);
    expect(drawn("p-savings-dot-0")).not.toBeNull();
    // October was carried.
    expect(drawn("p-savings-dot-1")).toBeNull();
    expect(screen.getAllByText("Sep", { includeHiddenElements: true })).toHaveLength(3);
    expect(screen.getAllByText("Nov", { includeHiddenElements: true })).toHaveLength(3);
  });
});
