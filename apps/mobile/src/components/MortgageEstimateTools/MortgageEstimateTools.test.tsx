import { act, fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { useState } from "react";
import { AccessibilityInfo } from "react-native";
import { hostElements, stringProp } from "../../testing/hostTree";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { MortgageEstimateTools } from "./MortgageEstimateTools";
import type { EstimateToolValues, MortgageEstimateToolsProps } from "./MortgageEstimateTools";
import { mortgageEstimateToolsStates } from "./MortgageEstimateTools.states";

const draw = (props: MortgageEstimateToolsProps) =>
  render(
    <ThemeProvider scheme="light">
      <MortgageEstimateTools {...props} />
    </ThemeProvider>,
  );

/** The tools with their figures fed back as the screen keeps them, each call kept in `seen`. */
function Fed({ seen }: { seen: Array<[string, unknown]> }) {
  const [values, setValues] = useState<EstimateToolValues>(
    mortgageEstimateToolsStates.fromPayment.values,
  );
  return (
    <MortgageEstimateTools
      {...mortgageEstimateToolsStates.fromPayment}
      values={values}
      onChange={(key, value) => {
        seen.push([key, value]);
        setValues((was) => ({ ...was, [key]: value }));
      }}
    />
  );
}

const headline = (id: string) => screen.getByTestId(`estimate-tools-${id}-outcome-headline`);

/** The screen's fallbacks for "If rates change" while a field is blank (the engine's, by hand). */
const FALLBACK = { loanGbp: 180_000, annualRatePct: 4.5 } as const;

/** "If rates change" fed back as the screen does: a blank loan or rate shows the fallback. */
function FedRateChange({ seen }: { seen: Array<[string, unknown]> }) {
  const [values, setValues] = useState<EstimateToolValues>(
    mortgageEstimateToolsStates.rateChangeEmpty.values,
  );
  return (
    <MortgageEstimateTools
      {...mortgageEstimateToolsStates.rateChangeEmpty}
      values={values}
      rateChange={{
        loanGbp: values.rateChangeLoanGbp ?? FALLBACK.loanGbp,
        annualRatePct: values.rateChangeRatePct ?? FALLBACK.annualRatePct,
      }}
      onChange={(key, value) => {
        seen.push([key, value]);
        setValues((was) => ({ ...was, [key]: value }));
      }}
    />
  );
}

describe("MortgageEstimateTools", () => {
  it("offers web's tools as a choice, read for the group by web's name", async () => {
    const onToolChange = jest.fn();
    await draw({ ...mortgageEstimateToolsStates.fromPayment, onToolChange });
    expect(screen.getByRole("radio", { name: /From a monthly payment/ })).toBeChecked();
    await userEvent.setup().press(screen.getByRole("radio", { name: /From income/ }));
    expect(onToolChange).toHaveBeenCalledWith("from-income");
  });

  it("from a payment: the engine's loan, rounded, with web's note, above the inputs", async () => {
    await draw(mortgageEstimateToolsStates.fromPayment);
    // By hand: £1,000 a month at 5% over 300 months, r = 0.05 / 12. (1 + r)^300 = 3.48125, so the
    // loan is 1,000 x (1 - 1 / 3.48125) / r = 171,059, shown to three figures: ~£171,000.
    expect(headline("payment")).toHaveProp(
      "accessibilityLabel",
      "Estimated loan for this payment, ~£171,000, Repayment mortgage over 25 years, one rate for the whole term, no fees.",
    );
    expect(screen.getByLabelText("Monthly payment")).toHaveDisplayValue("1,000");
    expect(screen.getByLabelText("Interest rate")).toHaveDisplayValue("5");
    expect(screen.getByLabelText("Term in years")).toHaveDisplayValue("25");
    expect(screen.getByText("Assumption: one rate for the whole term.")).toBeOnTheScreen();
    // The outcome sits above the inputs (one column, parity log #673).
    const ids = hostElements().map((n) => stringProp(n, "testID"));
    expect(ids.indexOf("estimate-tools-payment-outcome")).toBeLessThan(
      ids.indexOf("estimate-tools-payment-inputs"),
    );
  });

  it("the prompts in place of a figure, never £0", async () => {
    await draw(mortgageEstimateToolsStates.needsRate);
    expect(
      screen.getByText("Enter an interest rate or add a deposit to see an estimated loan."),
    ).toBeOnTheScreen();
    await draw(mortgageEstimateToolsStates.noPayment);
    expect(screen.getByText("Enter a monthly payment to see an estimated loan.")).toBeOnTheScreen();
    expect(screen.queryByText("£0")).toBeNull();
  });

  it("with a deposit and no rate: the default band's helper and the deposit row", async () => {
    await draw(mortgageEstimateToolsStates.withDeposit);
    expect(
      screen.getByText(
        /^Using \d+(\.\d+)?% to \d+(\.\d+)?%\. Assumption: rates seen in November 2026 for this loan to value\. You can change it\.$/,
      ),
    ).toBeOnTheScreen();
    expect(screen.getByTestId("estimate-tools-payment-outcome-supporting-0")).toHaveProp(
      "accessibilityLabel",
      expect.stringMatching(
        /^With a £40,000 deposit, Property price ~£[\d,]+ to ~£[\d,]+, loan to value \d+% to \d+%$/,
      ),
    );
    // The drawer starts open when the deposit holds an amount.
    expect(screen.getByLabelText("Deposit")).toHaveDisplayValue("40,000");
    expect(screen.queryByTestId("estimate-tools-payment-stale")).toBeNull();
  });

  it("an old rate table says so under the rate", async () => {
    await draw(mortgageEstimateToolsStates.staleRates);
    expect(
      screen.getByText(
        "These rates are from November 2026, more than six months ago. You can type a current rate.",
      ),
    ).toBeOnTheScreen();
  });

  it("from income: 4 to 4.5 times the income, with web's note and assumption", async () => {
    await draw(mortgageEstimateToolsStates.fromIncome);
    // By hand: 52,000 x 4 = 208,000 and 52,000 x 4.5 = 234,000.
    expect(headline("income")).toHaveProp(
      "accessibilityLabel",
      "Estimated borrowing range, ~£208,000 to ~£234,000, Based on £52,000 yearly income at 4 to 4.5 times income.",
    );
    expect(screen.getByLabelText("Lower multiple of yearly income")).toHaveDisplayValue("4");
    expect(screen.getByLabelText("Upper multiple of yearly income")).toHaveDisplayValue("4.5");
    expect(
      screen.getByText(
        "Assumption: 4 to 4.5 times yearly income. Lenders set their own limits and checks. You can change these.",
      ),
    ).toBeOnTheScreen();
    await draw(mortgageEstimateToolsStates.noIncome);
    expect(
      screen.getByText("Enter yearly income to see an estimated borrowing range."),
    ).toBeOnTheScreen();
  });

  it("typing calls back with the value; a cleared term or multiple keeps the one held", async () => {
    const onChange = jest.fn();
    await draw({ ...mortgageEstimateToolsStates.fromPayment, onChange });
    const u = userEvent.setup();
    await u.clear(screen.getByLabelText("Interest rate"));
    expect(onChange).toHaveBeenLastCalledWith("annualRatePct", null);
    await u.clear(screen.getByLabelText("Term in years"));
    expect(onChange).not.toHaveBeenCalledWith("termYears", expect.anything());
    await u.type(screen.getByLabelText("Term in years"), "45");
    // LOAN_FROM_PAYMENT_LIMITS.termYears runs from 5 to 40.
    expect(onChange).toHaveBeenLastCalledWith("termYears", 40);
    onChange.mockClear();
    await draw({ ...mortgageEstimateToolsStates.fromIncome, onChange });
    await u.clear(screen.getByLabelText("Lower multiple of yearly income"));
    expect(onChange).not.toHaveBeenCalled();
    await u.type(screen.getByLabelText("Lower multiple of yearly income"), "3.5");
    expect(onChange).toHaveBeenLastCalledWith("lowMultiple", 3.5);
  });

  it("typing 30 into a cleared term ends on 30, its figures fed back as the screen does", async () => {
    const seen: Array<[string, unknown]> = [];
    await render(
      <ThemeProvider scheme="light">
        <Fed seen={seen} />
      </ThemeProvider>,
    );
    const term = screen.getByLabelText("Term in years");
    const u = userEvent.setup();
    await u.clear(term);
    await u.type(term, "30");
    // "3" is below the 5 year minimum but on its way to 30: never rewritten, never sent.
    expect(term).toHaveDisplayValue("30");
    expect(seen.filter(([key]) => key === "termYears")).toEqual([["termYears", 30]]);
    // A term left below the minimum is held at 5 years once focus leaves.
    await u.clear(term);
    await u.type(term, "3");
    await act(() => fireEvent(term, "blur"));
    expect(term).toHaveDisplayValue("5");
    expect(seen.at(-1)).toEqual(["termYears", 5]);
  });

  it("reads the new result once the inputs settle, never on arrival", async () => {
    jest.useFakeTimers();
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
    // React Native's Jest setup makes this a mock already, with calls from earlier tests.
    announce.mockClear();
    const props = mortgageEstimateToolsStates.fromPayment;
    const view = await draw(props);
    await act(async () => jest.advanceTimersByTimeAsync(2000));
    expect(announce).not.toHaveBeenCalled();
    await view.rerender(
      <ThemeProvider scheme="light">
        <MortgageEstimateTools {...props} values={{ ...props.values, monthlyPaymentGbp: 2000 }} />
      </ThemeProvider>,
    );
    await act(async () => jest.advanceTimersByTimeAsync(1000));
    // By hand: twice the payment is twice the loan, 342,118, so ~£342,000.
    expect(announce).toHaveBeenCalledWith("Estimated loan for this payment, ~£342,000");
    announce.mockRestore();
    jest.useRealTimers();
  });

  it("no word judges the figure", async () => {
    for (const props of Object.values(mortgageEstimateToolsStates)) {
      await draw(props);
      expect(screen.queryByText(/afford/i)).toBeNull();
      expect(screen.queryByText(/rough/i)).toBeNull();
    }
  });

  it("If rates change: web's new-loan mode from the loan and rate given, writing the zone's keys", async () => {
    const onChange = jest.fn();
    await draw({ ...mortgageEstimateToolsStates.rateChange, onChange });
    expect(screen.getByRole("radio", { name: /If rates change/ })).toBeChecked();
    // By hand (RateChangeTool.test): £200,000 at 4.5% over the tools' 25 years is £1,111.66.
    expect(headline("rate")).toHaveProp(
      "accessibilityLabel",
      "Payment at 4.5%, £1,112, Over 25 years, repayment.",
    );
    expect(screen.getByLabelText("Loan amount")).toHaveDisplayValue("200,000");
    const u = userEvent.setup();
    await u.clear(screen.getByLabelText("Loan amount"));
    expect(onChange).toHaveBeenLastCalledWith("rateChangeLoanGbp", null);
    await u.clear(screen.getByLabelText("Interest rate"));
    await u.type(screen.getByLabelText("Interest rate"), "5");
    expect(onChange).toHaveBeenLastCalledWith("rateChangeRatePct", 5);
    await u.clear(screen.getByLabelText("Rate change, in percentage points"));
    await u.type(screen.getByLabelText("Rate change, in percentage points"), "2");
    expect(onChange).toHaveBeenLastCalledWith("rateChangeDeltaPct", 2);
    expect(onChange).not.toHaveBeenCalledWith("rateChangeDeltaPct", null);
    await draw(mortgageEstimateToolsStates.rateChangeEmpty);
    expect(
      screen.getByText(
        "Add a loan amount, interest rate and term to see how rate changes affect the payment.",
      ),
    ).toBeOnTheScreen();
  });

  it("If rates change: a cleared loan stays blank while typing, the fallback shown once focus leaves", async () => {
    const seen: Array<[string, unknown]> = [];
    await render(
      <ThemeProvider scheme="light">
        <FedRateChange seen={seen} />
      </ThemeProvider>,
    );
    const loan = screen.getByLabelText("Loan amount");
    expect(loan).toHaveDisplayValue("180,000");
    const u = userEvent.setup();
    const typing = { skipBlur: true } as const;
    await u.clear(loan);
    await u.type(loan, "25", typing);
    expect(loan).toHaveDisplayValue("25");
    expect(seen.at(-1)).toEqual(["rateChangeLoanGbp", 25]);
    // Digit by digit back to blank: the fallback comes back as the value, never into the words.
    await u.type(loan, "{Backspace}", typing);
    expect(loan).toHaveDisplayValue("2");
    await u.type(loan, "{Backspace}", typing);
    expect(loan).toHaveDisplayValue("");
    expect(seen.at(-1)).toEqual(["rateChangeLoanGbp", null]);
    await u.type(loan, "210000", typing);
    expect(loan).toHaveDisplayValue("210000");
    expect(seen.at(-1)).toEqual(["rateChangeLoanGbp", 210_000]);
    await act(() => fireEvent(loan, "blur"));
    expect(loan).toHaveDisplayValue("210,000");
    // Emptied while focused, then left: the figure in use shows again.
    await u.type(
      loan,
      "{Backspace}{Backspace}{Backspace}{Backspace}{Backspace}{Backspace}{Backspace}",
      typing,
    );
    expect(loan).toHaveDisplayValue("");
    await act(() => fireEvent(loan, "blur"));
    expect(loan).toHaveDisplayValue("180,000");
    // The rate behaves the same.
    const rate = screen.getByLabelText("Interest rate");
    expect(rate).toHaveDisplayValue("4.5");
    await u.clear(rate);
    await u.type(rate, "5", typing);
    await u.type(rate, "{Backspace}", typing);
    expect(rate).toHaveDisplayValue("");
    expect(seen.at(-1)).toEqual(["rateChangeRatePct", null]);
    await act(() => fireEvent(rate, "blur"));
    expect(rate).toHaveDisplayValue("4.5");
  });

  it.each(Object.entries(mortgageEstimateToolsStates))(
    "%s holds at 200%% text",
    async (_n, props) => {
      await expectHoldsAtDoubleText(<MortgageEstimateTools {...props} />);
    },
  );
});
