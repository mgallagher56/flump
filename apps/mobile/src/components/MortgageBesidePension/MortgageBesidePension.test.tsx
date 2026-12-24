import { act, render, screen, userEvent, within } from "@testing-library/react-native";
import { useState } from "react";
import { AccessibilityInfo } from "react-native";
import { callProp } from "../../testing/hostTree";
import { textStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { MortgageBesidePension } from "./MortgageBesidePension";
import type { MortgageBesidePensionProps } from "./MortgageBesidePension";
import { mortgageBesidePensionStates } from "./MortgageBesidePension.states";

const ID = "mortgage-beside-pension";
const user = userEvent.setup();
/** Holds the tool's inputs, as the Mortgage screen's zone does. */
function Held(props: MortgageBesidePensionProps) {
  const [inputs, setInputs] = useState(props.inputs);
  return (
    <MortgageBesidePension
      {...props}
      inputs={inputs}
      onInputsChange={(change) => setInputs((was) => ({ ...was, ...change }))}
    />
  );
}
const ui = (props: MortgageBesidePensionProps) => (
  <ThemeProvider scheme="light">
    <Held {...props} />
  </ThemeProvider>
);
const openMore = () => user.press(screen.getByText("Show the tax rate and years compared"));
const pension = () => within(screen.getByTestId(`${ID}-pension`));
const retype = async (label: string, text: string) => {
  const field = screen.getByLabelText(label);
  await user.clear(field);
  if (text) {
    await user.type(field, text);
  }
};

/** Past the announcement's wait. */
const settle = () => act(async () => jest.advanceTimersByTime(1000));

describe("MortgageBesidePension", () => {
  it("shows the plan's example A on two sides with the same rows", async () => {
    await render(ui(mortgageBesidePensionStates.ownPension));
    expect(
      screen.getByLabelText("After 10 years, less owed on the mortgage (estimate), £30,240"),
    ).toBeOnTheScreen();
    expect(
      screen.getByLabelText("After 10 years, in the pension after tax (estimate), £32,802"),
    ).toBeOnTheScreen();
    const overpay = within(screen.getByTestId(`${ID}-overpay`));
    for (const label of ["Less take-home pay", "Added by tax relief"]) {
      expect(overpay.getByText(label)).toBeOnTheScreen();
      expect(pension().getByText(label)).toBeOnTheScreen();
    }
    expect(overpay.getByText("£6,240")).toBeOnTheScreen();
    expect(pension().getByText("Projected growth at 5% a year")).toBeOnTheScreen();
    expect(pension().getByText("−£5,789")).toBeOnTheScreen();
    // No pay saved: no choice of how it is paid in.
    expect(screen.queryByTestId(`${ID}-pay-in`)).toBeNull();
  });

  it("through work: the deductions, the April 2029 change and a switch to an own pension", async () => {
    await render(ui(mortgageBesidePensionStates.throughWork));
    expect(
      pension().getByText("£277.78 a month goes in for £200 less take-home pay."),
    ).toBeOnTheScreen();
    expect(
      pension().getByText(/^From April 2029 it is £250\.00 a month in this estimate/),
    ).toBeOnTheScreen();
    await user.press(screen.getByTestId(`${ID}-pay-in`));
    await user.press(screen.getByTestId(`${ID}-pay-in-option-own`));
    expect(pension().getByText("Added by tax relief")).toBeOnTheScreen();
    expect(
      pension().getByText("£250.00 a month goes in for £200 less take-home pay."),
    ).toBeOnTheScreen();
  });

  it("the way of paying in it starts with is not a change", async () => {
    const onInputsChange = jest.fn();
    await render(
      <ThemeProvider scheme="light">
        <MortgageBesidePension
          {...mortgageBesidePensionStates.throughWork}
          inputs={{ ...mortgageBesidePensionStates.throughWork.inputs, payIn: "own" }}
          onInputsChange={onInputsChange}
        />
      </ThemeProvider>,
    );
    await user.press(screen.getByTestId(`${ID}-pay-in`));
    await user.press(screen.getByTestId(`${ID}-pay-in-option-work`));
    expect(onInputsChange).toHaveBeenLastCalledWith({ payIn: null });
  });

  it("the years never show more than the mortgage has left", async () => {
    const { values, ...rest } = mortgageBesidePensionStates.ownPension;
    await render(ui({ ...rest, values: { ...values, remainingTerm: 8 } }));
    await openMore();
    expect(screen.getByLabelText("Years to compare").props.value).toBe("8");
  });

  it("the typed growth and years and the chosen tax change the figures", async () => {
    await render(ui(mortgageBesidePensionStates.ownPension));
    await openMore();
    await retype("Pension growth each year", "0");
    await retype("Years to compare", "5");
    await user.press(screen.getByTestId(`${ID}-tax`));
    await user.press(screen.getByTestId(`${ID}-tax-option-0`));
    // £250 a month for 60 months with no growth and no tax.
    expect(
      screen.getByLabelText("After 5 years, in the pension after tax (estimate), £15,000"),
    ).toBeOnTheScreen();
    expect(pension().getByText("Tax at 0% when taken out")).toBeOnTheScreen();
  });

  it("a blank growth shows blank, and the side names the rate it used", async () => {
    await render(ui(mortgageBesidePensionStates.ownPension));
    await retype("Pension growth each year", "");
    expect(screen.getByLabelText("Pension growth each year").props.value).toBe("");
    expect(pension().getByText("Projected growth at 5% a year")).toBeOnTheScreen();
  });

  it("a growth it cannot read keeps the last rate and says what to type", async () => {
    await render(ui(mortgageBesidePensionStates.ownPension));
    await retype("Pension growth each year", "4.25");
    // One decimal place is taken: "4.2" was the last it could read.
    expect(pension().getByText("Projected growth at 4.2% a year")).toBeOnTheScreen();
    expect(screen.getByText(/up to 1 decimal place/)).toBeOnTheScreen();
  });

  it("the amount is the zone's shared overpayment, and blank is none", async () => {
    const onOverpaymentChange = jest.fn();
    await render(ui({ ...mortgageBesidePensionStates.ownPension, onOverpaymentChange }));
    await user.clear(screen.getByLabelText("Less take-home pay each month"));
    expect(onOverpaymentChange).toHaveBeenLastCalledWith(0);
  });

  it("says what is missing in place of figures", async () => {
    await render(ui(mortgageBesidePensionStates.noAmount));
    expect(screen.getByText("Choose an amount each month to see both sides.")).toBeOnTheScreen();
    expect(screen.queryByTestId(`${ID}-pension`)).toBeNull();
  });

  it("reads out the first totals and then why they went, once the amount settles", async () => {
    jest.useFakeTimers();
    const announce = jest
      .spyOn(AccessibilityInfo, "announceForAccessibility")
      .mockImplementation(() => {});
    try {
      const { rerender } = await render(ui(mortgageBesidePensionStates.noAmount));
      await settle();
      expect(announce).not.toHaveBeenCalled();
      await rerender(ui(mortgageBesidePensionStates.ownPension));
      await settle();
      expect(announce.mock.calls).toEqual([
        [
          "Overpaying the mortgage. After 10 years, less owed on the mortgage (estimate): £30,240. Paying into a pension. After 10 years, in the pension after tax (estimate): £32,802.",
        ],
      ]);
      await rerender(ui(mortgageBesidePensionStates.noAmount));
      await settle();
      expect(announce).toHaveBeenLastCalledWith("Choose an amount each month to see both sides.");
    } finally {
      announce.mockRestore();
      jest.useRealTimers();
    }
  });

  it("keeps each side's title in whole words and its total on one line at large text", async () => {
    await render(ui(mortgageBesidePensionStates.ownPension));
    const title = screen.getByRole("header", { name: "Overpaying the mortgage" });
    const size = () => textStyle(title.props.style).fontSize ?? 0;
    const full = size();
    await act(() => {
      callProp(title, "onTextLayout", {
        nativeEvent: { lines: [{ text: "Overpayi" }, { text: "ng the " }, { text: "mortgage" }] },
      });
    });
    expect(size()).toBeLessThan(full);
    expect(screen.getByText("£30,240").props).toMatchObject({
      numberOfLines: 1,
      adjustsFontSizeToFit: true,
    });
  });

  it("says when the overpaid mortgage ends the comparison", async () => {
    await render(ui(mortgageBesidePensionStates.endsWithMortgage));
    expect(screen.getByTestId(`${ID}-ends`)).toHaveTextContent(
      /because the overpaid mortgage would end then\.$/,
    );
  });

  it.each(Object.entries(mortgageBesidePensionStates))(
    "%s holds at 200%% text",
    async (_name, props) => {
      await expectHoldsAtDoubleText(<MortgageBesidePension {...props} />);
    },
  );
});
