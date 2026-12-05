import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider";
import { ToolInputs } from "./ToolInputs";
import type { ToolInputsProps } from "./ToolInputs";
import { toolInputsStates } from "./ToolInputs.states";

const draw = (props: ToolInputsProps) =>
  render(
    <ThemeProvider scheme="light">
      <ToolInputs {...props} />
    </ThemeProvider>,
  );

describe("ToolInputs", () => {
  it("draws a labelled field per input, with its value and hint", async () => {
    await draw(toolInputsStates.overdraft);
    expect(screen.getByLabelText("Average amount overdrawn")).toHaveDisplayValue("1,200");
    expect(screen.getByLabelText("Overdraft interest rate (EAR)")).toHaveDisplayValue("39.9");
    expect(
      screen.getByText(
        "The equivalent annual rate (EAR) shown in your banking app or on your statement.",
      ),
    ).toBeOnTheScreen();
  });

  it("a blank field stays blank, never 0", async () => {
    await draw(toolInputsStates.mixed);
    expect(screen.getByLabelText("Balance on the 0% card")).toHaveDisplayValue("");
  });

  it("calls back with a value inside the limit as typed", async () => {
    const onChange = jest.fn();
    await draw({ ...toolInputsStates.overdraft, onChange });
    const field = screen.getByTestId("tool-inputs-balance");
    await userEvent.setup().clear(field);
    await userEvent.setup().type(field, "25000");
    // 25,000 is the limit itself (OVERDRAFT_LIMITS.balance.max): kept as typed.
    expect(onChange).toHaveBeenLastCalledWith("balance", 25_000);
  });

  it("holds a value above the limit at the limit (ruling 8)", async () => {
    const onChange = jest.fn();
    await draw({ ...toolInputsStates.overdraft, onChange });
    const field = screen.getByTestId("tool-inputs-balance");
    await userEvent.setup().clear(field);
    await userEvent.setup().type(field, "25001");
    // One pound over the £25,000 limit is held at £25,000.
    expect(onChange).toHaveBeenLastCalledWith("balance", 25_000);
  });

  it("holds a whole number below its minimum at the minimum, and a rate above 60% at 60%", async () => {
    const onChange = jest.fn();
    await draw({ ...toolInputsStates.mixed, onChange });
    const months = screen.getByTestId("tool-inputs-months");
    await userEvent.setup().clear(months);
    await userEvent.setup().type(months, "0");
    // ZERO_PERCENT_LIMITS.months runs from 1 to 48.
    expect(onChange).toHaveBeenLastCalledWith("months", 1);
    const rate = screen.getByTestId("tool-inputs-rate");
    await userEvent.setup().clear(rate);
    await userEvent.setup().type(rate, "75");
    expect(onChange).toHaveBeenLastCalledWith("rate", 60);
  });

  it("calls back with null when a field is cleared", async () => {
    const onChange = jest.fn();
    await draw({ ...toolInputsStates.overdraft, onChange });
    await userEvent.setup().clear(screen.getByTestId("tool-inputs-rate"));
    expect(onChange).toHaveBeenLastCalledWith("rate", null);
  });

  it("text it cannot read is not sent, and the field says what to type", async () => {
    const onChange = jest.fn();
    await draw({ ...toolInputsStates.overdraft, onChange });
    const rate = screen.getByTestId("tool-inputs-rate");
    await userEvent.setup().type(rate, "5");
    // "39.95" has two decimals where the rate takes one: nothing is sent, so the tool keeps 39.9.
    expect(onChange).not.toHaveBeenCalled();
    expect(rate).toHaveDisplayValue("39.95");
    expect(
      screen.getByText("Enter a percentage with up to 1 decimal place, such as 24.9."),
    ).toBeOnTheScreen();
    await userEvent.setup().type(rate, "{Backspace}");
    expect(onChange).toHaveBeenLastCalledWith("rate", 39.9);
    expect(screen.queryByText(/^Enter a percentage/)).toBeNull();
  });

  it("says what to type in pounds and in whole numbers", async () => {
    const onChange = jest.fn();
    await draw({ ...toolInputsStates.mixed, onChange });
    await userEvent.setup().type(screen.getByTestId("tool-inputs-balance"), "1.234");
    expect(screen.getByText("Enter an amount in pounds, such as 250 or 250.50.")).toBeOnTheScreen();
    await userEvent.setup().type(screen.getByTestId("tool-inputs-months"), ".5");
    expect(screen.getByText("Enter a whole number, such as 12.")).toBeOnTheScreen();
    expect(onChange).not.toHaveBeenCalledWith("balance", null);
    expect(onChange).not.toHaveBeenCalledWith("months", null);
  });

  it("a number shows two places and its unit, and holds inside its limit (S22)", async () => {
    const onChange = jest.fn();
    await draw({ ...toolInputsStates.numbers, onChange });
    // A saved 235 month term is 19.5833... years, shown to two places as web's slider.
    expect(screen.getByLabelText("Term in years")).toHaveDisplayValue("19.58");
    expect(screen.getByText("years", { includeHiddenElements: true })).toBeTruthy();
    const multiple = screen.getByTestId("tool-inputs-high");
    await userEvent.setup().clear(multiple);
    await userEvent.setup().type(multiple, "12");
    // INCOME_MULTIPLE_LIMITS runs from 0 to 10.
    expect(onChange).toHaveBeenLastCalledWith("high", 10);
    await userEvent.setup().type(multiple, ".125");
    expect(
      screen.getByText("Enter a number with up to 2 decimal places, such as 4.5."),
    ).toBeOnTheScreen();
  });

  it("a figure below a minimum it may grow past waits for focus to leave (S22 term)", async () => {
    const onChange = jest.fn();
    await draw({ ...toolInputsStates.numbers, onChange });
    const term = screen.getByTestId("tool-inputs-term");
    const u = userEvent.setup();
    await u.clear(term);
    await u.type(term, "3", { skipBlur: true });
    // LOAN_FROM_PAYMENT_LIMITS.termYears runs from 5: "3" may be on its way to 30.
    expect(onChange).not.toHaveBeenCalledWith("term", expect.anything());
    expect(term).toHaveDisplayValue("3");
    await u.type(term, "0");
    expect(onChange).toHaveBeenLastCalledWith("term", 30);
    await u.clear(term);
    await u.type(term, "2");
    // Left at 2 years, it is held at the 5 year minimum once focus leaves.
    expect(onChange).toHaveBeenLastCalledWith("term", 5);
    expect(term).toHaveDisplayValue("5");
  });

  it.each(Object.entries(toolInputsStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<ToolInputs {...props} />);
  });
});
