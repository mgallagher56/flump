import { selectSavingsForecast } from "@flump/finance-engine/savings";
import type { SavingsForecastValues } from "@flump/finance-engine/savings";
import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider";
import type { ChartFigureProps } from "../ChartFigure/ChartFigure";
import { SavingsWhatIf } from "./SavingsWhatIf";
import type { SavingsWhatIfProps } from "./SavingsWhatIf";
import { savingsWhatIfStates } from "./SavingsWhatIf.states";

let mockChartHidden = false;
jest.mock("../ChartFigure", () => {
  const actual = jest.requireActual<typeof import("../ChartFigure")>("../ChartFigure");
  return {
    ChartFigure: (props: ChartFigureProps) => (mockChartHidden ? null : actual.ChartFigure(props)),
  };
});

const draw = (props: SavingsWhatIfProps) =>
  render(
    <ThemeProvider scheme="light">
      <SavingsWhatIf {...props} />
    </ThemeProvider>,
  );

/** The home owner's £17,600 grown with these inputs, as the screen passes it. */
const grown = (values: Partial<SavingsForecastValues>) => {
  const forecastValues = {
    ...savingsWhatIfStates.grow.forecastValues,
    ...values,
  };
  return { forecastValues, forecast: selectSavingsForecast(forecastValues, 17_600) };
};

describe("SavingsWhatIf", () => {
  it("How it could grow: web's typed fields, the result, the chart and its data", async () => {
    // By hand: no interest, £300 a month for 5 years is 300 x 60 = 18,000 on top of 17,600, so
    // 35,600, three significant figures "~£35,600".
    await draw({ ...savingsWhatIfStates.grow, ...grown({ rate: null }) });
    expect(screen.getByLabelText("Monthly amount")).toBeOnTheScreen();
    expect(screen.getByLabelText("Rate (AER)")).toBeOnTheScreen();
    expect(screen.getByLabelText("Years ahead")).toBeOnTheScreen();
    expect(screen.getByText("A ballpark figure is fine.")).toBeOnTheScreen();
    expect(screen.getByLabelText("Estimated balance in 5 years, ~£35,600")).toBeOnTheScreen();
    expect(
      screen.getByRole("image", {
        name: "Estimated savings balance. Estimated balance each year, with interest added monthly.",
      }),
    ).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByText("Show data"));
    // You pay in 18,000; each year adds 3,600: 2027 is 21,200 and 2031 is 35,600.
    expect(screen.getByLabelText("You pay in, £18,000")).toBeOnTheScreen();
    expect(screen.getByLabelText("2027, £21,200")).toBeOnTheScreen();
    expect(screen.getByLabelText("2031, £35,600")).toBeOnTheScreen();
  });

  it("grows at the AER: one year at 4% on £17,600 with nothing going in", async () => {
    // By hand: 17,600 x 1.04 = 18,304, three significant figures "~£18,300".
    await draw({ ...savingsWhatIfStates.grow, ...grown({ monthly: null, rate: 4, years: 1 }) });
    expect(screen.getByTestId("savings-what-if-grow-outcome").props.children).toBe("~£18,300");
  });

  it("the goal is a sentence under the result", async () => {
    // By hand: 30,000 - 17,600 = 12,400 at £300 a month and no interest is 41.3, so 42 months.
    await draw({ ...savingsWhatIfStates.grow, ...grown({ rate: null, goal: 30_000 }) });
    expect(screen.getByTestId("savings-what-if-grow-goal-line").props.children).toBe(
      "Estimated time to reach your goal: 3 years 6 months",
    );
  });

  it("nothing going in and no rate: web's prompt and no chart", async () => {
    await draw(savingsWhatIfStates.flat);
    expect(
      screen.getByText(
        "Add a monthly amount or an interest rate to see how your savings could grow.",
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId("savings-what-if-grow-chart")).toBeNull();
  });

  it("typing sends each input up, years kept to web's 1 to 40", async () => {
    const onForecastChange = jest.fn();
    await draw({ ...savingsWhatIfStates.grow, onForecastChange });
    const u = userEvent.setup();
    await u.clear(screen.getByTestId("savings-what-if-grow-monthly"));
    await u.type(screen.getByTestId("savings-what-if-grow-monthly"), "450");
    expect(onForecastChange).toHaveBeenLastCalledWith("monthly", 450);
    await u.clear(screen.getByTestId("savings-what-if-grow-years"));
    expect(onForecastChange).not.toHaveBeenCalledWith("years", null);
    await u.type(screen.getByTestId("savings-what-if-grow-years"), "50");
    expect(onForecastChange).toHaveBeenLastCalledWith("years", 40);
    await u.clear(screen.getByTestId("savings-what-if-grow-years"));
    await u.type(screen.getByTestId("savings-what-if-grow-years"), "0");
    expect(onForecastChange).toHaveBeenLastCalledWith("years", 1);
  });

  it("the tools switch on the segmented choice", async () => {
    const onToolChange = jest.fn();
    await draw({ ...savingsWhatIfStates.grow, onToolChange });
    await userEvent.setup().press(screen.getByRole("radio", { name: "Time to a target" }));
    expect(onToolChange).toHaveBeenCalledWith("deposit");
  });

  it("Time to a target: the time, the month it is reached and what is still to save", async () => {
    await draw(savingsWhatIfStates.target);
    // By hand: the target opens on 20,000 (the next round 5,000 above 17,600); 20,000 - 17,600 =
    // 2,400 at £300 a month is 8 months, so from November 2026 it is reached by July 2027.
    expect(screen.getByLabelText("Target amount").props.value).toBe("20,000");
    expect(
      screen.getByLabelText(
        "Time to your target, not counting interest, 8 months, Reached by Jul 2027, Still to save: £2,400.",
      ),
    ).toBeOnTheScreen();
  });

  it("no monthly saving: web's sentence in place of a figure", async () => {
    await draw(savingsWhatIfStates.targetNotReached);
    expect(screen.getByTestId("savings-what-if-target-outcome").props.children).toBe(
      "With no monthly saving, this target is not reached in this estimate.",
    );
  });

  // ChartFigure draws its end label inside its fixed-height plot by design (as on the account
  // page), so these checks leave the chart out; everything else must hold.
  it.each(Object.entries(savingsWhatIfStates))("%s holds at 200%% text", async (_n, props) => {
    mockChartHidden = true;
    try {
      await expectHoldsAtDoubleText(<SavingsWhatIf {...props} />);
    } finally {
      mockChartHidden = false;
    }
  });
});
