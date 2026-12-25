import { fireEvent, render, screen } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { HideAmountsContext } from "../../theme/hideAmounts";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { HomeChartCard } from "./HomeChartCard";
import type { HomeChartCardProps } from "./HomeChartCard";
import { homeChartCardStates as states } from "./HomeChartCard.states";

const draw = (props: HomeChartCardProps, hidden = false) =>
  render(
    <ThemeProvider scheme="light">
      <HideAmountsContext.Provider value={{ hidden }}>
        <HomeChartCard {...props} />
      </HideAmountsContext.Provider>
    </ThemeProvider>,
  );

describe("HomeChartCard", () => {
  it("opens its options, named by what the chart shows", async () => {
    const onOptions = jest.fn();
    await draw({ ...states.chart, onOptions });
    const title = screen.getByTestId("home-chart-pie-title").props.children;
    await fireEvent.press(screen.getByRole("button", { name: `Options for ${title}` }));
    expect(onOptions).toHaveBeenCalledTimes(1);
  });

  it("with amounts hidden, the button names the chart and not its figures", async () => {
    await draw(states.chart, true);
    expect(screen.getByRole("button", { name: "Options for Pie" })).toBeOnTheScreen();
  });

  it("offers nothing to change where nothing can be saved", async () => {
    await draw(states.offline);
    expect(screen.queryByTestId("home-chart-pie-options")).toBeNull();
  });

  it("holds at 200% text", async () => {
    await expectHoldsAtDoubleText(<HomeChartCard {...states.chart} />);
  });
});
