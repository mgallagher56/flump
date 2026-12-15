import type { MortgageScenarioValues } from "@flump/finance-engine/mortgage";
import { fireEvent, render, screen, userEvent, within } from "@testing-library/react-native";
import { useState } from "react";
import { AtPageWidth, styleOf } from "../../testing/pageLayout";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { FieldResets } from "../FormField/FormField";
import { Text } from "../Text/Text";
import { MortgageWhatIf } from "./MortgageWhatIf";
import type { MortgageWhatIfProps } from "./MortgageWhatIf";
import { mortgageWhatIfStates } from "./MortgageWhatIf.states";

const draw = (props: MortgageWhatIfProps) =>
  render(
    <ThemeProvider scheme="light">
      <MortgageWhatIf {...props} />
    </ThemeProvider>,
  );

function StatefulMortgageWhatIf() {
  const [values, setValues] = useState<MortgageScenarioValues>(mortgageWhatIfStates.overpay.values);
  const [delta, setDelta] = useState<number | null>(1);
  const [resets, setResets] = useState(0);
  return (
    <FieldResets.Provider value={resets}>
      <MortgageWhatIf
        {...mortgageWhatIfStates.overpay}
        values={values}
        onChange={(key, value) => setValues((was) => ({ ...was, [key]: value }))}
        delta={delta}
        onDeltaChange={setDelta}
      />
      {/* Stands in for ScenarioZone's Reset: the saved figures back and the fields drawn afresh. */}
      <Text
        testID="test-reset"
        onPress={() => {
          setValues(mortgageWhatIfStates.overpay.values);
          setResets((n) => n + 1);
        }}
      >
        Reset
      </Text>
    </FieldResets.Provider>
  );
}

/** The Overpay outcome, the interest saved and the payment with the extra, as one label. */
const overpayResult = () =>
  String(screen.getByTestId("mortgage-what-if-overpay-result").props.accessibilityLabel);

const overpayAt = (width: number | null) => (
  <AtPageWidth width={width}>
    <StatefulMortgageWhatIf />
  </AtPageWidth>
);

describe("MortgageWhatIf", () => {
  it("Overpay at £0: the prompt, the rate assumption and no table columns for the extra", async () => {
    await draw(mortgageWhatIfStates.overpay);
    expect(screen.getByText("Type an amount to see what changes")).toBeOnTheScreen();
    expect(
      screen.getByText("Assumes the rate stays at 4.5% for the whole term."),
    ).toBeOnTheScreen();
    // 218 months is 18 years 2 months.
    expect(
      screen.getByText("Illustration: the mortgage is paid off over 18 years 2 months."),
    ).toBeOnTheScreen();
  });

  it("£200 extra: sooner, the interest saved as a rounded estimate and the payment with it", async () => {
    await draw(mortgageWhatIfStates.overpaying);
    expect(screen.getByText("Paid off sooner by")).toBeOnTheScreen();
    // The engine's figures for £186,000 at 4.5% over 218 months with £200 extra; the payment with
    // the extra is the scheduled £1,250.47 plus £200, shown as £1,450.
    expect(screen.getByTestId("mortgage-what-if-overpay-row").props.children).toBe(
      "Monthly payment with the extra: £1,450",
    );
    // Observed from the engine: £18,539.30 saved, rounded to three figures, and 42 months sooner.
    expect(screen.getByTestId("mortgage-what-if-overpay-note").props.children).toBe(
      "Less interest in total (estimate): ~£18,500. Assumes the rate stays at 4.5% for the whole term.",
    );
    expect(screen.getByTestId("mortgage-what-if-overpay-outcome").props.children).toBe(
      "3 years 6 months",
    );
  });

  it("the yearly table behind Show data, a row a year from today", async () => {
    await draw(mortgageWhatIfStates.overpaying);
    await userEvent.setup().press(screen.getByText("Show data"));
    expect(
      screen.getByText("Mortgage balance by year, no overpayment and with overpayment"),
    ).toBeOnTheScreen();
    // The first row is this year at the whole balance on both lines.
    expect(
      screen.getByLabelText(
        "2026, Balance owed, no overpayment £186,000, Balance owed, with overpayment £186,000",
      ),
    ).toBeOnTheScreen();
  });

  it("typing an overpayment calls back with it; clearing it is £0", async () => {
    const onChange = jest.fn();
    await draw({ ...mortgageWhatIfStates.overpay, onChange });
    const user = userEvent.setup();
    await user.type(screen.getByTestId("mortgage-what-if-overpay-extra"), "150");
    expect(onChange).toHaveBeenLastCalledWith("overpayment", 150);
    await user.clear(screen.getByTestId("mortgage-what-if-overpay-extra"));
    expect(onChange).toHaveBeenLastCalledWith("overpayment", 0);
  });

  it("Rate change: the payment now and 1 point either way, from the fixed rate's end", async () => {
    await draw(mortgageWhatIfStates.rateChange);
    expect(screen.getByTestId("mortgage-what-if-rate-basis").props.children).toBe(
      "Starting from £186,000 at 4.5%, fixed until July 2028.",
    );
    expect(screen.getByText("Payment at 4.5%")).toBeOnTheScreen();
    // Observed from the engine (estimateMortgageAtFixEnd, roundRateChange): £1,251 now, £1,343
    // (+£93) a point higher, £1,162 (−£89) a point lower, from £174,547 owed at the fix end.
    expect(screen.getByTestId("mortgage-what-if-rate-base").props.children).toBe("£1,251");
    expect(
      screen.getByLabelText("Payment at 5.5%, 1 point higher, £1,343 (+£93)"),
    ).toBeOnTheScreen();
    expect(
      screen.getByLabelText("Payment at 3.5%, 1 point lower, £1,162 (−£89)"),
    ).toBeOnTheScreen();
    expect(
      screen.getByText(
        "Starting from your estimated balance of £174,547 when your fixed rate ends in July 2028.",
      ),
    ).toBeOnTheScreen();
  });

  it("a blank rate change shows the payment now and no comparison", async () => {
    await draw({ ...mortgageWhatIfStates.rateChange, delta: null });
    expect(screen.getByText("Payment at 4.5%")).toBeOnTheScreen();
    expect(screen.queryByTestId("mortgage-what-if-rate-comparisons")).toBeNull();
  });

  it("with no rate saved, each tool names what to add", async () => {
    await draw(mortgageWhatIfStates.missing);
    expect(
      screen.getByText("Add your interest rate to see what overpaying would change."),
    ).toBeOnTheScreen();
    await draw({ ...mortgageWhatIfStates.missing, tool: "rate-change" });
    expect(
      screen.getByText(
        "Add a loan amount, interest rate and term to see how rate changes affect the payment.",
      ),
    ).toBeOnTheScreen();
  });

  it("the tool choice, and Overpay or save on the website", async () => {
    const onToolChange = jest.fn();
    const onPress = jest.fn();
    await draw({
      ...mortgageWhatIfStates.overpay,
      onToolChange,
      overpayOrSave: { label: "Overpay or save on the website", onPress },
    });
    const user = userEvent.setup();
    await user.press(screen.getByTestId("mortgage-what-if-tool-rate-change"));
    expect(onToolChange).toHaveBeenCalledWith("rate-change");
    await user.press(screen.getByRole("link", { name: "Overpay or save on the website" }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("Starting figures: years and months typed set the term in years, marked as changed", async () => {
    const onChange = jest.fn();
    await draw({
      ...mortgageWhatIfStates.overpay,
      values: { ...mortgageWhatIfStates.overpay.values, remainingTerm: 20 },
      onChange,
    });
    const user = userEvent.setup();
    await user.press(screen.getByText("Starting figures"));
    expect(screen.getByTestId("mortgage-what-if-edited-remainingTerm")).toBeOnTheScreen();
    expect(screen.queryByTestId("mortgage-what-if-edited-loanAmount")).toBeNull();
    await user.clear(screen.getByTestId("mortgage-what-if-months"));
    await user.type(screen.getByTestId("mortgage-what-if-months"), "6");
    // 20 years and 6 months is 246 months, 20.5 years.
    expect(onChange).toHaveBeenLastCalledWith("remainingTerm", 20.5);
  });

  it("unreadable words keep the last readable figure and show the field error; blank stays blank", async () => {
    await render(
      <ThemeProvider scheme="light">
        <StatefulMortgageWhatIf />
      </ThemeProvider>,
    );
    const extra = screen.getByTestId("mortgage-what-if-overpay-extra");
    await fireEvent.changeText(extra, "200");
    expect(screen.getByTestId("mortgage-what-if-overpay-outcome").props.children).toBe(
      "3 years 6 months",
    );
    await fireEvent.changeText(extra, "abc");
    expect(screen.getByTestId("mortgage-what-if-overpay-outcome").props.children).toBe(
      "3 years 6 months",
    );
    expect(screen.getByText("Enter an amount in pounds, such as 250 or 250.50.")).toBeOnTheScreen();
    await fireEvent.changeText(extra, "");
    expect(screen.queryByText("Enter an amount in pounds, such as 250 or 250.50.")).toBeNull();
    expect(extra).toHaveDisplayValue("");

    await fireEvent.changeText(extra, "200");
    await fireEvent.press(screen.getByText("Starting figures"));
    const balance = screen.getByTestId("mortgage-what-if-balance");
    await fireEvent.changeText(balance, "abc");
    expect(screen.getByTestId("mortgage-what-if-overpay-outcome").props.children).toBe(
      "3 years 6 months",
    );
    expect(screen.getByText("Enter an amount in pounds, such as 250 or 250.50.")).toBeOnTheScreen();
    await fireEvent.changeText(balance, "186000");
    expect(screen.queryByText("Enter an amount in pounds, such as 250 or 250.50.")).toBeNull();

    const rate = screen.getByTestId("mortgage-what-if-rate-to-try");
    await fireEvent.changeText(rate, "abc");
    expect(screen.getByTestId("mortgage-what-if-overpay-outcome").props.children).toBe(
      "3 years 6 months",
    );
    expect(
      screen.getByText("Enter a percentage with up to 2 decimal places, such as 4.25."),
    ).toBeOnTheScreen();
    await fireEvent.changeText(rate, "4.5");
    expect(
      screen.queryByText("Enter a percentage with up to 2 decimal places, such as 4.25."),
    ).toBeNull();

    const years = screen.getByTestId("mortgage-what-if-years");
    await fireEvent.changeText(years, "abc");
    expect(screen.getByTestId("mortgage-what-if-overpay-outcome").props.children).toBe(
      "3 years 6 months",
    );
    expect(screen.getByText("Enter a whole number, such as 12.")).toBeOnTheScreen();
    await fireEvent.changeText(years, "");
    expect(screen.queryByText("Enter a whole number, such as 12.")).toBeNull();
    expect(years).toHaveDisplayValue("");

    await fireEvent.changeText(years, "18");
    const months = screen.getByTestId("mortgage-what-if-months");
    await fireEvent.changeText(months, "abc");
    expect(screen.getByTestId("mortgage-what-if-overpay-outcome").props.children).toBe(
      "3 years 6 months",
    );
    expect(screen.getByText("Enter a whole number, such as 12.")).toBeOnTheScreen();
    await fireEvent.changeText(months, "");
    expect(screen.queryByText("Enter a whole number, such as 12.")).toBeNull();
    expect(months).toHaveDisplayValue("");
  });

  it("a blank balance or rate keeps the last readable figure; a blank years or months box counts as 0", async () => {
    await render(
      <ThemeProvider scheme="light">
        <StatefulMortgageWhatIf />
      </ThemeProvider>,
    );
    await fireEvent.changeText(screen.getByTestId("mortgage-what-if-overpay-extra"), "200");
    const saved = overpayResult();
    expect(saved).toContain("3 years 6 months");
    await fireEvent.press(screen.getByText("Starting figures"));
    const balance = screen.getByTestId("mortgage-what-if-balance");
    await fireEvent.changeText(balance, "");
    expect(balance).toHaveDisplayValue("");
    expect(overpayResult()).toBe(saved);
    await fireEvent.changeText(balance, "186000");
    const rate = screen.getByTestId("mortgage-what-if-rate-to-try");
    await fireEvent.changeText(rate, "");
    expect(rate).toHaveDisplayValue("");
    expect(overpayResult()).toBe(saved);
    await fireEvent.changeText(rate, "4.5");
    expect(overpayResult()).toBe(saved);

    // 18 years 2 months saved; a blank months box is 18 years, the same as typing 0.
    const years = screen.getByTestId("mortgage-what-if-years");
    const months = screen.getByTestId("mortgage-what-if-months");
    await fireEvent.changeText(months, "0");
    const eighteenYears = overpayResult();
    expect(eighteenYears).not.toBe(saved);
    await fireEvent.changeText(months, "2");
    expect(overpayResult()).toBe(saved);
    await fireEvent.changeText(months, "");
    expect(months).toHaveDisplayValue("");
    expect(years).toHaveDisplayValue("18");
    expect(overpayResult()).toBe(eighteenYears);
    // Both blank: the last readable term, 18 years, stands.
    await fireEvent.changeText(years, "");
    expect(years).toHaveDisplayValue("");
    expect(months).toHaveDisplayValue("");
    expect(overpayResult()).toBe(eighteenYears);
    // A blank years box with 2 months typed is 2 months, the same as typing 0 years.
    await fireEvent.changeText(months, "2");
    expect(years).toHaveDisplayValue("");
    const twoMonths = overpayResult();
    expect(twoMonths).not.toBe(eighteenYears);
    await fireEvent.changeText(years, "0");
    expect(overpayResult()).toBe(twoMonths);
    await fireEvent.changeText(years, "18");
    expect(overpayResult()).toBe(saved);
  });

  it("Reset forgets a blank years box, so the next months entry keeps the saved years", async () => {
    await render(
      <ThemeProvider scheme="light">
        <StatefulMortgageWhatIf />
      </ThemeProvider>,
    );
    await fireEvent.changeText(screen.getByTestId("mortgage-what-if-overpay-extra"), "200");
    const saved = overpayResult();
    await fireEvent.press(screen.getByText("Starting figures"));
    await fireEvent.changeText(screen.getByTestId("mortgage-what-if-years"), "");
    await fireEvent.changeText(screen.getByTestId("mortgage-what-if-months"), "3");
    expect(overpayResult()).not.toBe(saved);
    await fireEvent.press(screen.getByTestId("test-reset"));
    await fireEvent.changeText(screen.getByTestId("mortgage-what-if-overpay-extra"), "200");
    expect(overpayResult()).toBe(saved);
    expect(screen.getByTestId("mortgage-what-if-years")).toHaveDisplayValue("18");
    // 18 years 2 months saved: typing 2 months again is the saved term, not 2 months.
    await fireEvent.changeText(screen.getByTestId("mortgage-what-if-months"), "2");
    expect(overpayResult()).toBe(saved);
  });

  it.each(Object.entries(mortgageWhatIfStates))("%s holds at 200%% text", async (_n, props) => {
    await expectHoldsAtDoubleText(<MortgageWhatIf {...props} />);
  });

  describe("on a wide page (tablet plan, piece 3)", () => {
    it("Overpay: from 840 the extra in 4 twelfths beside the outcome; stacked 12 apart under it", async () => {
      await render(overpayAt(null));
      expect(styleOf("mortgage-what-if-overpay").flexDirection).toBeUndefined();
      expect(styleOf("mortgage-what-if-overpay").gap).toBe(12);
      expect(styleOf("mortgage-what-if-overpay-results").gap).toBe(12);
      await screen.rerender(overpayAt(839));
      expect(styleOf("mortgage-what-if-overpay").flexDirection).toBeUndefined();
      await screen.rerender(overpayAt(840));
      expect(styleOf("mortgage-what-if-overpay")).toMatchObject({ flexDirection: "row", gap: 24 });
      // Web's 4 and 8 twelfths (`controlsSpan={4}` on OverpaymentSimulator).
      expect(styleOf("mortgage-what-if-overpay-controls")).toMatchObject({ flexGrow: 4 });
      expect(styleOf("mortgage-what-if-overpay-results")).toMatchObject({ flexGrow: 8 });
      const controls = within(screen.getByTestId("mortgage-what-if-overpay-controls"));
      expect(controls.getByTestId("mortgage-what-if-overpay-extra")).toBeOnTheScreen();
      const results = within(screen.getByTestId("mortgage-what-if-overpay-results"));
      expect(results.getByTestId("mortgage-what-if-overpay-result")).toBeOnTheScreen();
      expect(results.getByTestId("mortgage-what-if-overpay-summary")).toBeOnTheScreen();
      // The tool choice and Starting figures run the zone's width, as web's.
      expect(controls.queryByTestId("mortgage-what-if-starting-toggle")).toBeNull();
    });

    it("keeps the typed extra and the open table as the page turns across 840", async () => {
      await render(overpayAt(839));
      const input = screen.getByTestId("mortgage-what-if-overpay-extra");
      await fireEvent.changeText(input, "200");
      await userEvent.setup().press(screen.getByRole("button", { name: "Show data" }));
      expect(screen.getByTestId("mortgage-what-if-overpay-table")).toBeOnTheScreen();
      await screen.rerender(overpayAt(840));
      expect(styleOf("mortgage-what-if-overpay").flexDirection).toBe("row");
      expect(screen.getByTestId("mortgage-what-if-overpay-extra")).toBe(input);
      expect(input).toHaveDisplayValue("200");
      expect(screen.getByTestId("mortgage-what-if-overpay-table")).toBeOnTheScreen();
      await screen.rerender(overpayAt(839));
      expect(screen.getByTestId("mortgage-what-if-overpay-extra")).toBe(input);
    });
  });
});
