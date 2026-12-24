import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { HideAmountsContext } from "../../theme/hideAmounts";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { YearPlanMonths } from "./YearPlanMonths";
import type { YearPlanMonthsProps } from "./YearPlanMonths";
import { yearPlanMonthsStates } from "./YearPlanMonths.states";

const draw = (props: YearPlanMonthsProps, hidden = false) =>
  render(
    <ThemeProvider scheme="light">
      <HideAmountsContext.Provider value={{ hidden }}>
        <YearPlanMonths {...props} />
      </HideAmountsContext.Provider>
    </ThemeProvider>,
  );

describe("YearPlanMonths", () => {
  it("reads each month with its result and the bill that lands", async () => {
    await draw(yearPlanMonthsStates.shortMonthOpen);
    // 2,400 - 950 - 790 - 310 - 150 = 200; March also has the 600 car insurance.
    expect(screen.getByLabelText("January 2027, £200 left over, This month")).toBeOnTheScreen();
    expect(
      screen.getByLabelText("March 2027, Short by £400, Car insurance £600"),
    ).toBeOnTheScreen();
    expect(
      screen.getByLabelText("September 2027, £20 left over, MOT and service £180"),
    ).toBeOnTheScreen();
  });

  it("opens a month to its entries and says where a short one could draw from", async () => {
    await draw({ plan: yearPlanMonthsStates.shortMonthOpen.plan });
    expect(screen.queryByTestId("year-plan-detail-2027-03")).toBeNull();
    await userEvent.setup().press(screen.getByTestId("year-plan-month-2027-03"));
    expect(
      screen.getByText("£400 left over from earlier months in this plan, if you keep it."),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText("Car insurance, £600, Bills")).toBeOnTheScreen();
    expect(screen.getByLabelText("Going out, £2,650")).toBeOnTheScreen();
  });

  it("says a month is not set, and which entry leaves it so", async () => {
    await draw({ ...yearPlanMonthsStates.entryNotSet, initiallyOpen: "2027-02" });
    expect(screen.getByLabelText("February 2027, Not set")).toBeOnTheScreen();
    expect(screen.getByText(/^Rent is not set in your budget/)).toBeOnTheScreen();
  });

  it("gives no amount or short month away where amounts are hidden", async () => {
    await draw(yearPlanMonthsStates.shortMonthOpen, true);
    expect(screen.getByLabelText("March 2027, Hidden")).toBeOnTheScreen();
    expect(screen.queryAllByTestId("year-plan-bar", { includeHiddenElements: true })).toEqual([]);
    expect(screen.queryByText(/£\d|Short/)).toBeNull();
  });

  it.each(Object.entries(yearPlanMonthsStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<YearPlanMonths {...props} />);
  });
});
