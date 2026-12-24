import { act, fireEvent, render, screen, userEvent, within } from "@testing-library/react-native";
import { useState } from "react";
import { AccessibilityInfo } from "react-native";
import { hostElements, stringProp } from "../../testing/hostTree";
import { AtPageWidth, styleOf } from "../../testing/pageLayout";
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

function FedTool({ initial }: { initial: "from-payment" | "from-income" }) {
  const [tool, setTool] = useState<"from-payment" | "from-income">(initial);
  const [values, setValues] = useState<EstimateToolValues>(
    mortgageEstimateToolsStates.fromPayment.values,
  );
  return (
    <MortgageEstimateTools
      {...mortgageEstimateToolsStates.fromPayment}
      tool={tool}
      onToolChange={(next) => setTool(next)}
      values={values}
      onChange={(key, value) => setValues((was) => ({ ...was, [key]: value }))}
    />
  );
}
const toolsAt = (
  width: number | null,
  initial: "from-payment" | "from-income" = "from-payment",
) => (
  <AtPageWidth width={width}>
    <FedTool initial={initial} />
  </AtPageWidth>
);
/** The order a screen reader meets a tool's two columns in: the tree's order. */
const columns = (id: string) =>
  screen
    .getAllByTestId(new RegExp(`^estimate-tools-${id}-(controls|results)$`))
    .map((n) => String(n.props.testID).replace(`estimate-tools-${id}-`, ""));

describe("MortgageEstimateTools", () => {
  it("offers web's tools as a choice, read for the group by web's name", async () => {
    const onToolChange = jest.fn();
    await draw({ ...mortgageEstimateToolsStates.fromPayment, onToolChange });
    expect(screen.getByRole("radio", { name: /From a monthly payment/ })).toBeChecked();
    await userEvent.setup().press(screen.getByRole("radio", { name: /From income/ }));
    expect(onToolChange).toHaveBeenCalledWith("from-income");
    // "If rates change" lives on Mortgage, with the real loan (choice F): two tools only.
    expect(screen.getAllByRole("radio")).toHaveLength(2);
    expect(screen.queryByRole("radio", { name: /If rates change/ })).toBeNull();
  });

  it("from a payment: the engine's loan, rounded, with web's note, above the inputs", async () => {
    await draw(mortgageEstimateToolsStates.fromPayment);
    // By hand: £1,000 a month at 5% over 300 months, r = 0.05 / 12. (1 + r)^300 = 3.48125, so the
    // loan is 1,000 x (1 - 1 / 3.48125) / r = 171,059, shown to three figures: ~£171,000.
    expect(headline("payment")).toHaveProp(
      "accessibilityLabel",
      "Estimated loan for this payment, ~£171,000, This assumes a repayment mortgage over 25 years with no fees and one rate for the whole term.",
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

  it.each(Object.entries(mortgageEstimateToolsStates))(
    "%s holds at 200%% text",
    async (_n, props) => {
      await expectHoldsAtDoubleText(<MortgageEstimateTools {...props} />);
    },
  );

  describe("on a wide page (tablet plan, piece 3)", () => {
    it.each(["payment", "income"] as const)(
      "%s: the outcome above the inputs 16 apart under 840; the inputs in 5 twelfths, first and left, from 840",
      async (id) => {
        const initial = id === "payment" ? "from-payment" : "from-income";
        await render(toolsAt(null, initial));
        expect(columns(id)).toEqual(["results", "controls"]);
        expect(styleOf(`estimate-tools-${id}`).gap).toBe(16);
        expect(styleOf(`estimate-tools-${id}-controls`).gap).toBe(16);
        await screen.rerender(toolsAt(839, initial));
        expect(columns(id)).toEqual(["results", "controls"]);
        expect(styleOf(`estimate-tools-${id}`).flexDirection).toBeUndefined();
        await screen.rerender(toolsAt(840, initial));
        expect(columns(id)).toEqual(["controls", "results"]);
        // Web's 5 and 7 twelfths (`controlsSpan={5}` on LoanFromPaymentTool and IncomeMultipleTool).
        expect(styleOf(`estimate-tools-${id}`)).toMatchObject({ flexDirection: "row", gap: 24 });
        expect(styleOf(`estimate-tools-${id}-controls`)).toMatchObject({ flexGrow: 5 });
        expect(styleOf(`estimate-tools-${id}-results`)).toMatchObject({ flexGrow: 7 });
        const controls = within(screen.getByTestId(`estimate-tools-${id}-controls`));
        expect(controls.getByTestId(`estimate-tools-${id}-deposit-toggle`)).toBeOnTheScreen();
        expect(
          within(screen.getByTestId(`estimate-tools-${id}-results`)).getByTestId(
            `estimate-tools-${id}-outcome-headline`,
          ),
        ).toBeOnTheScreen();
      },
    );

    it("keeps a typed payment and the open deposit drawer as the page turns across 840", async () => {
      await render(toolsAt(839));
      await fireEvent.changeText(screen.getByLabelText("Monthly payment"), "1200");
      await userEvent.setup().press(screen.getByTestId("estimate-tools-payment-deposit-toggle"));
      expect(screen.getByLabelText("Deposit")).toBeOnTheScreen();
      await screen.rerender(toolsAt(840));
      expect(columns("payment")).toEqual(["controls", "results"]);
      expect(screen.getByLabelText("Monthly payment")).toHaveDisplayValue("1200");
      expect(screen.getByLabelText("Deposit")).toBeOnTheScreen();
      await screen.rerender(toolsAt(839));
      expect(screen.getByLabelText("Monthly payment")).toHaveDisplayValue("1200");
      expect(screen.getByLabelText("Deposit")).toBeOnTheScreen();
    });
  });
});
