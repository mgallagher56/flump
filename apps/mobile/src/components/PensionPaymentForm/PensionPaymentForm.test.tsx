import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { PensionPaymentForm } from "./PensionPaymentForm";
import type { PensionPaymentFormProps } from "./PensionPaymentForm";
import { pensionPaymentFormStates } from "./PensionPaymentForm.states";

const ui = (props: PensionPaymentFormProps) => (
  <ThemeProvider scheme="light">
    <PensionPaymentForm {...props} />
  </ThemeProvider>
);

const id = "pension-payment-form";

describe("PensionPaymentForm", () => {
  it("says what the provider adds, and saves what the person paid as a savings expense", async () => {
    const onSave = jest.fn();
    const user = userEvent.setup();
    await render(ui({ ...pensionPaymentFormStates.add, onSave }));
    expect(screen.queryByTestId(`${id}-top-up`)).toBeNull();
    await user.type(screen.getByTestId(`${id}-amount`), "8000");
    // 8,000 / 0.8 = 10,000.
    expect(screen.getByTestId(`${id}-top-up`)).toHaveTextContent(
      "If this payment gets tax relief, your provider adds £2,000, so £10,000 goes into your pension.",
    );
    await user.press(screen.getByTestId(`${id}-save`));
    expect(onSave).toHaveBeenCalledWith({
      ...pensionPaymentFormStates.add.initial,
      amount: 8000,
    });
  });

  it("does not save without an amount, and says why", async () => {
    const onSave = jest.fn();
    const onInvalid = jest.fn();
    await render(ui({ ...pensionPaymentFormStates.add, onSave, onInvalid }));
    await userEvent.setup().press(screen.getByTestId(`${id}-save`));
    expect(screen.getByText("Enter an amount above £0.")).toBeOnTheScreen();
    expect(onInvalid).toHaveBeenCalledTimes(1);
    expect(onSave).not.toHaveBeenCalled();
  });

  it("keeps the account and notes of a saved payment, and drops the end date of a one-off", async () => {
    const onSave = jest.fn();
    const user = userEvent.setup();
    const { initial } = pensionPaymentFormStates.edit;
    await render(
      ui({
        ...pensionPaymentFormStates.edit,
        initial: { ...initial, endDate: "2026-12-31" },
        onSave,
      }),
    );
    await user.press(screen.getByText("One-off"));
    expect(screen.queryByTestId(`${id}-end-date`)).toBeNull();
    await user.press(screen.getByTestId(`${id}-save`));
    expect(onSave).toHaveBeenCalledWith({ ...initial, frequency: "one-off", endDate: "" });
  });

  it("leaves a link to an account the phone has not read as it was", async () => {
    const onSave = jest.fn();
    await render(ui({ ...pensionPaymentFormStates.edit, accounts: [], onSave }));
    await userEvent.setup().press(screen.getByTestId(`${id}-save`));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ accountId: "sipp" }));
  });

  it("sends nothing offline", async () => {
    const onSave = jest.fn();
    await render(ui({ ...pensionPaymentFormStates.edit, offline: true, onSave }));
    await userEvent.setup().press(screen.getByTestId(`${id}-save`));
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByTestId(`${id}-offline`)).toBeOnTheScreen();
  });

  it.each(Object.entries(pensionPaymentFormStates))("%s holds at 200%% text", async (_n, props) => {
    await expectHoldsAtDoubleText(<PensionPaymentForm {...props} />);
  });
});
