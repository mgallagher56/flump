import { render, screen } from "@testing-library/react-native";
import type { ComponentProps } from "react";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { PlusExampleChart } from "./PlusExampleChart";
import { plusExampleChartStates as states } from "./PlusExampleChart.states";

const show = (props: ComponentProps<typeof PlusExampleChart>) =>
  render(
    <ThemeProvider scheme="light">
      <PlusExampleChart {...props} />
    </ThemeProvider>,
  );

describe("PlusExampleChart", () => {
  it("draws the example household's chart, with nothing to change", async () => {
    await show(states.inAndOut);
    expect(screen.getByTestId("home-chart-plus-inAndOut-title")).toBeOnTheScreen();
    expect(screen.queryByTestId("home-chart-plus-inAndOut-options")).toBeNull();
  });

  it("holds at 200% text", async () => {
    await expectHoldsAtDoubleText(<PlusExampleChart {...states.ownAndOwe} />);
  });
});
