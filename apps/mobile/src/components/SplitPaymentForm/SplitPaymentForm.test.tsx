import { render, screen, userEvent } from "@testing-library/react-native";
import { PRIYA, SAM, TODAY, TOM } from "../../data/splitCostsTestData";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { SplitPaymentForm } from "./SplitPaymentForm";
import type { SplitPaymentFormProps } from "./SplitPaymentForm";
import { splitPaymentFormStates } from "./SplitPaymentForm.states";

const f = (name: string) => `split-payment-form-${name}`;

async function show(over: Partial<SplitPaymentFormProps> = {}) {
  const props = {
    ...splitPaymentFormStates.toSettle,
    onSave: jest.fn(),
    onInvalid: jest.fn(),
    ...over,
  };
  await render(
    <ThemeProvider scheme="light">
      <SplitPaymentForm {...props} />
    </ThemeProvider>,
  );
  return { props, user: userEvent.setup() };
}

describe("SplitPaymentForm", () => {
  it("starts from the line that was marked as paid, and says no money moves", async () => {
    const { props, user } = await show();
    expect(
      screen.getByText("Flump keeps a record only. It does not move any money."),
    ).toBeOnTheScreen();
    await user.press(screen.getByTestId(f("submit")));
    expect(props.onSave).toHaveBeenCalledWith({ from: PRIYA, to: SAM, amount: 5, date: TODAY });
  });

  it("takes part of the amount, and another person", async () => {
    const { props, user } = await show();
    await user.clear(screen.getByTestId(f("amount")));
    await user.type(screen.getByTestId(f("amount")), "2.50");
    await user.press(screen.getByTestId(f("from")));
    await user.press(screen.getByTestId(f(`from-option-${TOM}`)));
    await user.press(screen.getByTestId(f("submit")));
    expect(props.onSave).toHaveBeenCalledWith({ from: TOM, to: SAM, amount: 2.5, date: TODAY });
  });

  it("refuses one person paying themselves, a missing amount and a date that is not one", async () => {
    const { props, user } = await show({ initial: { from: SAM, to: SAM, amount: null } });
    await user.clear(screen.getByTestId(f("date-year")));
    await user.press(screen.getByTestId(f("submit")));
    expect(screen.getByText("Choose two different people.")).toBeOnTheScreen();
    expect(screen.getByText("Enter an amount above zero, such as 12.50.")).toBeOnTheScreen();
    expect(screen.getByText("Enter a date.")).toBeOnTheScreen();
    expect(props.onSave).not.toHaveBeenCalled();
    expect(props.onInvalid).toHaveBeenCalledTimes(1);
  });

  it.each(Object.entries(splitPaymentFormStates))(
    "holds at 200% text: %s",
    async (_name, props) => {
      await expectHoldsAtDoubleText(<SplitPaymentForm {...props} />);
    },
  );
});
