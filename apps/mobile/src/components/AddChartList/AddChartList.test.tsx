import { HOME_CHART_TYPES } from "@flump/api-contract";
import { HOME_CHART_EMPTY, HOME_CHARTS } from "@flump/copy/homeCharts";
import { HOME_CHARTS_PLUS_NOTE } from "@flump/copy/plan";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { HideAmountsContext } from "../../theme/hideAmounts";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { AddChartList } from "./AddChartList";
import type { AddChartListProps } from "./AddChartList";
import { addChartListStates as states } from "./AddChartList.states";

const HIDDEN = { includeHiddenElements: true } as const;

const draw = (props: AddChartListProps, hidden = false) =>
  render(
    <ThemeProvider scheme="light">
      <HideAmountsContext.Provider value={{ hidden }}>
        <AddChartList {...props} />
      </HideAmountsContext.Provider>
    </ThemeProvider>,
  );

describe("AddChartList", () => {
  it("offers every kind of chart, and passes on the one picked", async () => {
    const onPick = jest.fn();
    await draw({ ...states.withPlus, onPick });
    for (const type of HOME_CHART_TYPES) {
      expect(screen.getByTestId(`add-chart-${type}`)).toHaveProp("accessibilityRole", "button");
    }
    await fireEvent.press(screen.getByRole("button", { name: /^Line\./ }));
    expect(onPick).toHaveBeenCalledWith("line");
    expect(screen.getByRole("button", { name: /^Pie\..*On Home$/ })).toBeOnTheScreen();
  });

  it("without Flump Plus: says so, opens the plan, and offers only what is theirs to bring back", async () => {
    const onOpenPlan = jest.fn();
    await draw({ ...states.withoutPlus, onOpenPlan });
    expect(screen.getByText(HOME_CHARTS_PLUS_NOTE)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("link", { name: "See Flump Plus" }));
    expect(onOpenPlan).toHaveBeenCalledTimes(1);
    expect(screen.getAllByRole("button")).toHaveLength(1);
    expect(screen.getByRole("button", { name: /^Blocks\./ })).toBeOnTheScreen();
  });

  it("offers none once Home is full", async () => {
    await draw(states.full);
    expect(screen.getByText(HOME_CHARTS.most)).toBeOnTheScreen();
    expect(screen.queryAllByRole("button")).toHaveLength(0);
  });

  it("says what a kind still needs in place of its hint", async () => {
    await draw({ ...states.withPlus, data: { ...states.withPlus.data, goals: [] } });
    expect(screen.getByTestId("add-chart-goalMarks")).toHaveAccessibleName(
      `Goal marks. ${HOME_CHART_EMPTY.goals}`,
    );
  });

  it("draws no picture while amounts are hidden", async () => {
    await draw(states.withPlus);
    expect(screen.getByTestId("add-chart-line-picture", HIDDEN)).toBeOnTheScreen();
    await screen.unmount();
    await draw(states.withPlus, true);
    expect(screen.queryByTestId("add-chart-line-picture", HIDDEN)).toBeNull();
  });

  it("holds at 200% text", async () => {
    await expectHoldsAtDoubleText(<AddChartList {...states.withoutPlus} />);
  });
});
