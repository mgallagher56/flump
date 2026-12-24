import {
  depositOutcome,
  depositReachedBy,
  selectSavingsForecast,
} from "@flump/finance-engine/savings";
import type { DepositTimelineValues, SavingsForecastValues } from "@flump/finance-engine/savings";
import { fireEvent, render, screen, userEvent, within } from "@testing-library/react-native";
import { useState } from "react";
import { asElement } from "../../testing/hostTree";
import { viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { NARROW_PAGE_LAYOUT, pageLayoutFor, PageLayoutContext } from "../../theme/pageColumn";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { SavingsWhatIf } from "./SavingsWhatIf";
import type { SavingsTool, SavingsWhatIfProps } from "./SavingsWhatIf";
import { savingsWhatIfStates } from "./SavingsWhatIf.states";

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

function StatefulSavingsWhatIf({
  initialTool = "forecast",
  initialForecast = savingsWhatIfStates.grow.forecastValues,
  initialDeposit = savingsWhatIfStates.target.depositValues,
}: {
  initialTool?: SavingsTool;
  initialForecast?: SavingsForecastValues;
  initialDeposit?: DepositTimelineValues;
}) {
  const [tool, setTool] = useState<SavingsTool>(initialTool);
  const [forecastValues, setForecastValues] = useState(initialForecast);
  const [depositValues, setDepositValues] = useState(initialDeposit);
  const forecast = selectSavingsForecast(forecastValues, 17_600);
  const deposit = depositOutcome(depositValues);
  const reachedBy =
    deposit.kind === "months" ? depositReachedBy({ year: 2026, month: 11 }, deposit.months) : null;
  return (
    <SavingsWhatIf
      tool={tool}
      onToolChange={setTool}
      forecastValues={forecastValues}
      onForecastChange={(key, value) => setForecastValues((v) => ({ ...v, [key]: value }))}
      forecast={forecast}
      startYear={2026}
      depositValues={depositValues}
      onDepositChange={(key, value) => setDepositValues((v) => ({ ...v, [key]: value }))}
      deposit={deposit}
      depositRate={null}
      reachedBy={reachedBy}
    />
  );
}

const whatIfAt = (width: number | null, initialTool: SavingsTool = "forecast") => (
  <ThemeProvider scheme="light">
    <PageLayoutContext.Provider
      value={width === null ? NARROW_PAGE_LAYOUT : pageLayoutFor("wide", width, 40)}
    >
      <StatefulSavingsWhatIf initialTool={initialTool} />
    </PageLayoutContext.Provider>
  </ThemeProvider>
);
const splitStyle = (id: string) => viewStyle(screen.getByTestId(id).props.style);

/** A drawn shape's points, in the order they are drawn. */
const pointsOf = (id: string): Array<Array<number>> =>
  Array.from(
    String(screen.getByTestId(id, { includeHiddenElements: true }).props.d).matchAll(
      /([\d.]+)[ ,]([\d.]+)/g,
    ),
    ([, x, y]) => [Number(x), Number(y)],
  );

describe("SavingsWhatIf", () => {
  it("Balance over time: web's typed fields, the result, the chart and its data", async () => {
    // By hand: no interest, £300 a month for 5 years is 300 x 60 = 18,000 on top of 17,600, so
    // 35,600, three significant figures "~£35,600".
    await draw({ ...savingsWhatIfStates.grow, ...grown({ rate: null }) });
    expect(screen.getByLabelText("Monthly amount")).toBeOnTheScreen();
    expect(screen.getByLabelText("Rate (AER)")).toBeOnTheScreen();
    expect(screen.getByLabelText("Years ahead")).toBeOnTheScreen();
    expect(screen.getByText("A ballpark figure is fine.")).toBeOnTheScreen();
    expect(
      screen.getByLabelText(
        "Estimated balance in 5 years, ~£35,600, Assumes the monthly amount set here and no interest. Add a rate to see a range.",
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByTestId("savings-what-if-grow-chart-band")).toBeNull();
    expect(
      screen.getByRole("image", {
        name: "Estimated savings balance. Estimated balance each year, with interest added monthly.",
      }),
    ).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByText("Show data"));
    // You pay in 18,000; each year adds 3,600: 2027 is 21,200 and 2031 is 35,600.
    expect(screen.getByLabelText("You pay in, £18,000")).toBeOnTheScreen();
    expect(screen.getByLabelText("2027, ~£21,200")).toBeOnTheScreen();
    expect(screen.getByLabelText("2031, ~£35,600")).toBeOnTheScreen();
  });

  it("grows at the AER: one year at 4% on £17,600 with nothing going in", async () => {
    // By hand: 17,600 x 1.03 = 18,128 and 17,600 x 1.05 = 18,480, "£18,100 to £18,500"; at 4%,
    // 17,600 x 1.04 = 18,304, "~£18,300".
    await draw({ ...savingsWhatIfStates.grow, ...grown({ monthly: null, rate: 4, years: 1 }) });
    expect(screen.getByTestId("savings-what-if-grow-outcome").props.children).toBe(
      "£18,100 to £18,500",
    );
    expect(screen.getByTestId("savings-what-if-grow-assumes")).toHaveTextContent(
      "Assumes nothing paid in and a rate between 3% and 5%. The dotted line uses the rate you set, 4%. The range comes from those two rates. It is not a best or worst case, and investments can fall in value.",
    );
    await userEvent.setup().press(screen.getByText("Show data"));
    expect(
      screen.getByLabelText("2027, ~£18,300, At 3% to 5% £18,100 to £18,500"),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText("2026, £17,600")).toBeOnTheScreen();
  });

  it("draws the range as a band round a dotted line, both on one scale", async () => {
    await draw(savingsWhatIfStates.grow);
    const chart = screen.getByTestId("savings-what-if-grow-chart");
    await fireEvent(chart, "layout", { nativeEvent: { layout: { width: 320, height: 200 } } });
    const line = pointsOf("savings-what-if-grow-chart-forecast");
    const band = pointsOf("savings-what-if-grow-chart-band");
    // Six years out along the high side, then back along the low one.
    expect(line).toHaveLength(6);
    expect(band).toHaveLength(12);
    expect(band[0]).toEqual(line[0]);
    expect(screen.getByText("Now", { includeHiddenElements: true })).toBeOnTheScreen();
    expect(screen.getByText("In 5 years", { includeHiddenElements: true })).toBeOnTheScreen();
    expect(band[11]).toEqual(line[0]);
    const [endX = 0, endY = 0] = line[5] ?? [];
    expect(band[5]?.[0]).toBe(endX);
    expect(band[5]?.[1]).toBeLessThan(endY);
    expect(band[6]?.[1]).toBeGreaterThan(endY);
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

  it("today's money: the switch keeps its height, clear of its info button", async () => {
    await draw(savingsWhatIfStates.grow);
    await fireEvent.press(screen.getByTestId("savings-what-if-grow-options-toggle"));
    const row = screen.getByTestId("savings-what-if-grow-todays-money-info-row");
    const inSlot = asElement(asElement(row.children[0])?.children[0]);
    expect(viewStyle(inSlot?.props.style).flex).toBeUndefined();
    const info = screen.getByTestId("savings-what-if-grow-todays-money-info-trigger");
    expect(viewStyle(info.props.style).marginLeft ?? 0).toBeGreaterThanOrEqual(0);
  });

  it("Time to a target: the time, the month it is reached and what is still to save", async () => {
    await draw(savingsWhatIfStates.target);
    // By hand: the target opens on 20,000 (the next round 5,000 above 17,600); 20,000 - 17,600 =
    // 2,400 to go. At 4.1% a year (0.3354% a month) and £300 a month, 17,600 is 19,772 after 6
    // months and 20,139 after 7, so from November 2026 it is reached by June 2027.
    expect(screen.getByLabelText("Target amount").props.value).toBe("20,000");
    expect(
      screen.getByLabelText(
        "Time to your target, 7 months, Reached by Jun 2027, Still to save: £2,400. Includes interest at 4.1% a year.",
      ),
    ).toBeOnTheScreen();
  });

  it("no account has a rate: the time counts no interest and says so", async () => {
    await draw(savingsWhatIfStates.targetNoRate);
    // By hand: 2,400 at £300 a month is 8 months.
    expect(
      screen.getByLabelText(
        "Time to your target, 8 months, Reached by Jul 2027, Still to save: £2,400. No interest is included, as no account has a rate.",
      ),
    ).toBeOnTheScreen();
  });

  it("a target past 50 years says so in place of a figure", async () => {
    await draw(savingsWhatIfStates.targetNotWithin);
    expect(screen.getByTestId("savings-what-if-target-outcome")).toHaveTextContent(
      "This estimate does not reach your target within 50 years.",
    );
  });

  it("each result has an info button saying how it is worked out", async () => {
    await draw(savingsWhatIfStates.target);
    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "About Time to your target" }));
    expect(
      screen.getByText(/Interest is added each month at your accounts' average rate/),
    ).toBeOnTheScreen();
    await screen.unmount();
    await draw(savingsWhatIfStates.grow);
    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "About Estimated balance in 5 years" }));
    expect(
      screen.getByText(/with interest added monthly. The low end uses a rate one point under/),
    ).toBeOnTheScreen();
  });

  it("no monthly saving: web's sentence in place of a figure", async () => {
    await draw(savingsWhatIfStates.targetNotReached);
    expect(screen.getByTestId("savings-what-if-target-outcome").props.children).toBe(
      "With no monthly saving, this target is not reached in this estimate.",
    );
  });

  it("unreadable words keep the last readable figure and show the field error; blank stays blank", async () => {
    await render(
      <ThemeProvider scheme="light">
        <StatefulSavingsWhatIf
          initialForecast={{
            ...savingsWhatIfStates.grow.forecastValues,
            rate: null,
          }}
        />
      </ThemeProvider>,
    );
    const monthly = screen.getByTestId("savings-what-if-grow-monthly");
    await fireEvent.changeText(monthly, "300");
    expect(screen.getByTestId("savings-what-if-grow-outcome").props.children).toBe("~£35,600");
    await fireEvent.changeText(monthly, "abc");
    expect(screen.getByTestId("savings-what-if-grow-outcome").props.children).toBe("~£35,600");
    expect(screen.getByText("Enter an amount in pounds, such as 250 or 250.50.")).toBeOnTheScreen();
    await fireEvent.changeText(monthly, "");
    expect(screen.queryByText("Enter an amount in pounds, such as 250 or 250.50.")).toBeNull();
    expect(monthly).toHaveDisplayValue("");

    const rate = screen.getByTestId("savings-what-if-grow-rate");
    await fireEvent.changeText(rate, "4");
    const years = screen.getByTestId("savings-what-if-grow-years");
    await fireEvent.changeText(years, "1");
    expect(screen.getByTestId("savings-what-if-grow-outcome").props.children).toBe(
      "£18,100 to £18,500",
    );
    await fireEvent.changeText(rate, "4.56");
    expect(screen.getByTestId("savings-what-if-grow-outcome").props.children).toBe(
      "£18,100 to £18,500",
    );
    expect(
      screen.getByText("Enter a percentage with up to 1 decimal place, such as 24.9."),
    ).toBeOnTheScreen();
    await fireEvent.changeText(rate, "");
    expect(
      screen.queryByText("Enter a percentage with up to 1 decimal place, such as 24.9."),
    ).toBeNull();
    expect(rate).toHaveDisplayValue("");

    await fireEvent.changeText(rate, "4");
    await fireEvent.changeText(years, "1");
    await fireEvent.changeText(years, "abc");
    expect(screen.getByTestId("savings-what-if-grow-outcome").props.children).toBe(
      "£18,100 to £18,500",
    );
    expect(screen.getByText("Enter a whole number, such as 12.")).toBeOnTheScreen();
    await fireEvent.changeText(years, "");
    expect(screen.queryByText("Enter a whole number, such as 12.")).toBeNull();
    expect(years).toHaveDisplayValue("");

    await fireEvent.press(screen.getByTestId("savings-what-if-grow-options-toggle"));
    await fireEvent.changeText(monthly, "300");
    await fireEvent.changeText(rate, "");
    await fireEvent.changeText(years, "5");
    const goal = screen.getByTestId("savings-what-if-grow-goal");
    await fireEvent.changeText(goal, "30000");
    expect(screen.getByTestId("savings-what-if-grow-goal-line").props.children).toBe(
      "Estimated time to reach your goal: 3 years 6 months",
    );
    await fireEvent.changeText(goal, "abc");
    expect(screen.getByTestId("savings-what-if-grow-goal-line").props.children).toBe(
      "Estimated time to reach your goal: 3 years 6 months",
    );
    expect(screen.getByText("Enter an amount in pounds, such as 250 or 250.50.")).toBeOnTheScreen();
    await fireEvent.changeText(goal, "");
    expect(screen.queryByText("Enter an amount in pounds, such as 250 or 250.50.")).toBeNull();
    expect(goal).toHaveDisplayValue("");

    await fireEvent.press(screen.getByRole("radio", { name: "Time to a target" }));
    const target = screen.getByTestId("savings-what-if-target-amount");
    const targetMonthly = screen.getByTestId("savings-what-if-target-monthly");
    await fireEvent.changeText(target, "20000");
    await fireEvent.changeText(targetMonthly, "300");
    expect(screen.getByTestId("savings-what-if-target-outcome")).toHaveTextContent("8 months");
    await fireEvent.changeText(target, "abc");
    expect(screen.getByTestId("savings-what-if-target-outcome")).toHaveTextContent("8 months");
    expect(screen.getByText("Enter an amount in pounds, such as 250 or 250.50.")).toBeOnTheScreen();
    await fireEvent.changeText(target, "");
    expect(screen.queryByText("Enter an amount in pounds, such as 250 or 250.50.")).toBeNull();
    expect(target).toHaveDisplayValue("");
    await fireEvent.changeText(target, "20000");
    await fireEvent.changeText(targetMonthly, "abc");
    expect(screen.getByTestId("savings-what-if-target-outcome")).toHaveTextContent("8 months");
    expect(screen.getByText("Enter an amount in pounds, such as 250 or 250.50.")).toBeOnTheScreen();
    await fireEvent.changeText(targetMonthly, "");
    expect(screen.queryByText("Enter an amount in pounds, such as 250 or 250.50.")).toBeNull();
    expect(targetMonthly).toHaveDisplayValue("");
  });

  it.each(Object.entries(savingsWhatIfStates))("%s holds at 200%% text", async (_n, props) => {
    await expectHoldsAtDoubleText(<SavingsWhatIf {...props} />);
  });

  describe("on a wide page (tablet plan, piece 3)", () => {
    it("Grow: the fields beside the outcome from 840; stacked 12 apart under it, as before", async () => {
      await render(whatIfAt(839));
      expect(splitStyle("savings-what-if-grow").flexDirection).toBeUndefined();
      expect(splitStyle("savings-what-if-grow").gap).toBe(12);
      expect(splitStyle("savings-what-if-grow-controls").gap).toBe(12);
      await screen.rerender(whatIfAt(840));
      expect(splitStyle("savings-what-if-grow")).toMatchObject({ flexDirection: "row", gap: 24 });
      // Web's 4 and 8 twelfths (`controlsSpan={4}` on SavingsForecast).
      expect(splitStyle("savings-what-if-grow-controls")).toMatchObject({ flexGrow: 4 });
      expect(splitStyle("savings-what-if-grow-results")).toMatchObject({ flexGrow: 8 });
      const controls = within(screen.getByTestId("savings-what-if-grow-controls"));
      expect(controls.getByLabelText("Monthly amount")).toBeOnTheScreen();
      expect(controls.getByLabelText("Years ahead")).toBeOnTheScreen();
      expect(
        within(screen.getByTestId("savings-what-if-grow-results")).getByTestId(
          "savings-what-if-grow-outcome",
        ),
      ).toBeOnTheScreen();
    });

    it("Target: the two fields beside the outcome from 840", async () => {
      await render(whatIfAt(null, "deposit"));
      expect(splitStyle("savings-what-if-target").flexDirection).toBeUndefined();
      expect(splitStyle("savings-what-if-target").gap).toBe(12);
      await screen.rerender(whatIfAt(840, "deposit"));
      expect(splitStyle("savings-what-if-target").flexDirection).toBe("row");
      // Web's 4 and 8 twelfths (`controlsSpan={4}` on DepositTimeline).
      expect(splitStyle("savings-what-if-target-controls")).toMatchObject({ flexGrow: 4 });
      expect(splitStyle("savings-what-if-target-results")).toMatchObject({ flexGrow: 8 });
      expect(
        within(screen.getByTestId("savings-what-if-target-results")).getByTestId(
          "savings-what-if-target-outcome",
        ),
      ).toBeOnTheScreen();
    });

    it("keeps a typed figure in the same field as the page turns across 840", async () => {
      await render(whatIfAt(840));
      const field = screen.getByTestId("savings-what-if-grow-monthly");
      await fireEvent.changeText(field, "450");
      const outcome = screen.getByTestId("savings-what-if-grow-outcome").props.children;
      await screen.rerender(whatIfAt(839));
      expect(screen.getByTestId("savings-what-if-grow-monthly")).toBe(field);
      expect(field).toHaveDisplayValue("450");
      expect(screen.getByTestId("savings-what-if-grow-outcome").props.children).toBe(outcome);
      await screen.rerender(whatIfAt(840));
      expect(screen.getByTestId("savings-what-if-grow-monthly")).toBe(field);
    });
  });
});
