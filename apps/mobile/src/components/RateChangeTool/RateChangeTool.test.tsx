import { fireEvent, render, screen, userEvent, within } from "@testing-library/react-native";
import { useState } from "react";
import { AtPageWidth, styleOf } from "../../testing/pageLayout";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { RateChangeTool } from "./RateChangeTool";
import type { RateChangeToolProps } from "./RateChangeTool";
import { rateChangeToolStates } from "./RateChangeTool.states";

const draw = (props: RateChangeToolProps) =>
  render(
    <ThemeProvider scheme="light">
      <RateChangeTool {...props} />
    </ThemeProvider>,
  );

/** The new-loan mode with its figures fed back as the screen keeps them, each call in `seen`. */
function Fed({ seen }: { seen: Array<[string, number | null]> }) {
  const [loan, setLoan] = useState<number | null>(200_000);
  const [rate, setRate] = useState<number | null>(4.5);
  const [delta, setDelta] = useState<number | null>(1);
  return (
    <RateChangeTool
      {...rateChangeToolStates.newLoan}
      loanGbp={loan}
      annualRatePct={rate}
      deltaPct={delta}
      onLoanChange={(value) => {
        seen.push(["loan", value]);
        setLoan(value);
      }}
      onRateChange={(value) => {
        seen.push(["rate", value]);
        setRate(value);
      }}
      onDeltaChange={(value) => {
        seen.push(["delta", value]);
        setDelta(value);
      }}
    />
  );
}

function StatefulSavedRateChange() {
  const [delta, setDelta] = useState<number | null>(null);
  return (
    <RateChangeTool
      {...rateChangeToolStates.savedMortgage}
      deltaPct={delta}
      onDeltaChange={setDelta}
    />
  );
}

const headline = () => screen.getByTestId("rate-change-outcome-headline");

const savedAt = (width: number | null) => (
  <AtPageWidth width={width}>
    <StatefulSavedRateChange />
  </AtPageWidth>
);
const newLoanAt = (width: number | null) => (
  <AtPageWidth width={width}>
    <Fed seen={[]} />
  </AtPageWidth>
);
/** The order a screen reader meets the two columns in: the tree's order. */
const columns = () =>
  screen.getAllByTestId(/^rate-change-(controls|results)$/).map((n) => String(n.props.testID));

describe("RateChangeTool", () => {
  it("saved mortgage: the basis line, the payment now and 1 point either way", async () => {
    await draw(rateChangeToolStates.savedMortgage);
    expect(screen.getByTestId("rate-change-basis").props.children).toBe(
      "Starting from £186,000 at 4.5%, fixed until July 2028.",
    );
    // The saved payment while the figures are the saved ones (MortgageWhatIf.test works the rest).
    expect(screen.getByTestId("rate-change-base").props.children).toBe("£1,251");
    expect(screen.queryByLabelText("Loan amount")).toBeNull();
    expect(screen.getByTestId("rate-change-comparisons")).toBeOnTheScreen();
  });

  it("new loan: the engine's payments, rounded, with web's labels, above the inputs", async () => {
    await draw(rateChangeToolStates.newLoan);
    // By hand: £200,000 over 300 months. At 4.5%, r = 0.00375, (1 + r)^300 = 3.0737, so the
    // payment is 200,000 x r x 3.0737 / 2.0737 = £1,111.66: £1,112. At 5.5%, r = 0.0045833,
    // (1 + r)^300 = 3.9430, payment £1,228.17: £1,228, up £116.51: £117. At 3.5%,
    // r = 0.0029167, (1 + r)^300 = 2.3959, payment £1,001.25: £1,001, down £110.41: £110.
    expect(headline()).toHaveProp(
      "accessibilityLabel",
      "Payment at 4.5%, £1,112, Over 25 years, repayment.",
    );
    expect(screen.getByTestId("rate-change-outcome-supporting-0")).toHaveProp(
      "accessibilityLabel",
      "Payment at 5.5%, 1 point higher, £1,228 (+£117)",
    );
    expect(screen.getByTestId("rate-change-outcome-supporting-1")).toHaveProp(
      "accessibilityLabel",
      "Payment at 3.5%, 1 point lower, £1,001 (−£110)",
    );
    expect(screen.getByLabelText("Loan amount")).toHaveDisplayValue("200,000");
    expect(screen.getByLabelText("Interest rate")).toHaveDisplayValue("4.5");
    expect(screen.getByLabelText("Rate change, in percentage points")).toHaveDisplayValue("1");
    expect(screen.queryByTestId("rate-change-basis")).toBeNull();
  });

  it("new loan without a loan or rate: web's prompt in place of a figure, never £0", async () => {
    await draw(rateChangeToolStates.newLoanEmpty);
    expect(headline()).toHaveProp(
      "accessibilityLabel",
      "Monthly payment, Add a loan amount, interest rate and term to see how rate changes affect the payment.",
    );
    expect(screen.queryByTestId("rate-change-outcome-supporting-0")).toBeNull();
    expect(screen.queryByText(/£0/)).toBeNull();
  });

  it("a change past its limit is named in the field's own unit, the % it shows (S22 review)", async () => {
    const seen: Array<[string, number | null]> = [];
    await render(
      <ThemeProvider scheme="light">
        <Fed seen={seen} />
      </ThemeProvider>,
    );
    const change = screen.getByTestId("rate-change-inputs-deltaPct");
    const u = userEvent.setup();
    await u.clear(change);
    await u.type(change, "9", { skipBlur: true });
    // RATE_CHANGE_LIMITS.deltaPct runs from 0.25 to 5, typed after the field's "%" suffix.
    expect(seen.at(-1)).toEqual(["delta", 5]);
    expect(
      screen.getByText("Enter a percentage from 0.25% to 5%. Until then, 5% is used."),
    ).toBeOnTheScreen();
  });

  it("typed rate and change, fed back, are never rewritten mid-typing and hold at the limits", async () => {
    const seen: Array<[string, number | null]> = [];
    await render(
      <ThemeProvider scheme="light">
        <Fed seen={seen} />
      </ThemeProvider>,
    );
    const u = userEvent.setup();
    const delta = screen.getByLabelText("Rate change, in percentage points");
    await u.clear(delta);
    // A cleared change keeps the one held, as web's slider can never be blank.
    expect(seen.some(([key, value]) => key === "delta" && value === null)).toBe(false);
    // "0" and "0." lead to 0.5: below the 0.25 minimum, they wait and are not rewritten.
    await u.type(delta, "0.5");
    expect(delta).toHaveDisplayValue("0.5");
    expect(seen.filter(([key]) => key === "delta")).toEqual([["delta", 0.5]]);
    // By hand: half a point either way on £200,000 at 4.5% over 25 years: 4% and 5%.
    expect(screen.getByTestId("rate-change-outcome-supporting-0")).toHaveProp(
      "accessibilityLabel",
      expect.stringMatching(/^Payment at 5%, 0\.5 points higher, /),
    );
    const rate = screen.getByLabelText("Interest rate");
    await u.clear(rate);
    await u.type(rate, "4.25");
    expect(rate).toHaveDisplayValue("4.25");
    expect(seen.at(-1)).toEqual(["rate", 4.25]);
    // Above the 12% limit: held at 12.
    await u.clear(rate);
    await u.type(rate, "15");
    expect(seen.at(-1)).toEqual(["rate", 12]);
    // Above the 5 point limit: held at 5.
    await u.clear(delta);
    await u.type(delta, "7");
    expect(seen.at(-1)).toEqual(["delta", 5]);
  });

  it("saved mortgage: unreadable words keep the last readable figure and show the field error; blank stays blank", async () => {
    await render(
      <ThemeProvider scheme="light">
        <StatefulSavedRateChange />
      </ThemeProvider>,
    );
    const delta = screen.getByTestId("rate-change-delta");
    await fireEvent.changeText(delta, "1");
    expect(
      screen.getByLabelText("Payment at 5.5%, 1 point higher, £1,343 (+£93)"),
    ).toBeOnTheScreen();
    await fireEvent.changeText(delta, "abc");
    expect(
      screen.getByLabelText("Payment at 5.5%, 1 point higher, £1,343 (+£93)"),
    ).toBeOnTheScreen();
    expect(
      screen.getByText("Enter a percentage with up to 2 decimal places, such as 4.25."),
    ).toBeOnTheScreen();
    await fireEvent.changeText(delta, "");
    expect(
      screen.queryByText("Enter a percentage with up to 2 decimal places, such as 4.25."),
    ).toBeNull();
    expect(delta).toHaveDisplayValue("");
    expect(screen.queryByTestId("rate-change-comparisons")).toBeNull();
  });

  it("new loan: unreadable words keep the last readable figure and show the field error", async () => {
    const seen: Array<[string, number | null]> = [];
    await render(
      <ThemeProvider scheme="light">
        <Fed seen={seen} />
      </ThemeProvider>,
    );
    const delta = screen.getByTestId("rate-change-inputs-deltaPct");
    await fireEvent.changeText(delta, "abc");
    expect(screen.getByTestId("rate-change-outcome-supporting-0")).toHaveProp(
      "accessibilityLabel",
      "Payment at 5.5%, 1 point higher, £1,228 (+£117)",
    );
    expect(
      screen.getByText("Enter a percentage with up to 2 decimal places, such as 4.25."),
    ).toBeOnTheScreen();
  });

  it.each(Object.entries(rateChangeToolStates))("%s holds at 200%% text", async (_n, props) => {
    await expectHoldsAtDoubleText(<RateChangeTool {...props} />);
  });

  describe("on a wide page (tablet plan, piece 3)", () => {
    it("saved mortgage: from 840 the basis and change in 5 twelfths beside the payments; stacked 12 apart under it", async () => {
      await render(savedAt(null));
      expect(styleOf("rate-change").flexDirection).toBeUndefined();
      expect(styleOf("rate-change").gap).toBe(12);
      await screen.rerender(savedAt(839));
      expect(styleOf("rate-change").flexDirection).toBeUndefined();
      await screen.rerender(savedAt(840));
      // Web's 5 and 7 twelfths (`controlsSpan={5}` on RateChangeTool).
      expect(styleOf("rate-change")).toMatchObject({ flexDirection: "row", gap: 24 });
      expect(styleOf("rate-change-controls")).toMatchObject({ flexGrow: 5 });
      expect(styleOf("rate-change-results")).toMatchObject({ flexGrow: 7 });
      const controls = within(screen.getByTestId("rate-change-controls"));
      expect(controls.getByTestId("rate-change-basis")).toBeOnTheScreen();
      expect(controls.getByTestId("rate-change-delta")).toBeOnTheScreen();
      expect(
        within(screen.getByTestId("rate-change-results")).getByTestId("rate-change-result"),
      ).toBeOnTheScreen();
    });

    it("saved mortgage: keeps the typed change as the page turns across 840", async () => {
      await render(savedAt(839));
      const input = screen.getByTestId("rate-change-delta");
      await fireEvent.changeText(input, "2");
      await screen.rerender(savedAt(840));
      expect(screen.getByTestId("rate-change-delta")).toBe(input);
      expect(input).toHaveDisplayValue("2");
      expect(screen.getByTestId("rate-change-comparisons")).toBeOnTheScreen();
      await screen.rerender(savedAt(839));
      expect(screen.getByTestId("rate-change-delta")).toBe(input);
    });

    it("new loan: the payments above the inputs 16 apart under 840, the inputs first and left from 840", async () => {
      await render(newLoanAt(null));
      expect(columns()).toEqual(["rate-change-results", "rate-change-controls"]);
      expect(styleOf("rate-change").gap).toBe(16);
      await screen.rerender(newLoanAt(839));
      expect(columns()).toEqual(["rate-change-results", "rate-change-controls"]);
      const loan = screen.getByLabelText("Loan amount");
      await fireEvent.changeText(loan, "250000");
      await screen.rerender(newLoanAt(840));
      expect(styleOf("rate-change")).toMatchObject({ flexDirection: "row", gap: 24 });
      expect(columns()).toEqual(["rate-change-controls", "rate-change-results"]);
      expect(styleOf("rate-change-controls")).toMatchObject({ flexGrow: 5 });
      expect(screen.getByLabelText("Loan amount")).toHaveDisplayValue("250000");
      await screen.rerender(newLoanAt(839));
      expect(columns()).toEqual(["rate-change-results", "rate-change-controls"]);
      expect(screen.getByLabelText("Loan amount")).toHaveDisplayValue("250000");
    });
  });
});
