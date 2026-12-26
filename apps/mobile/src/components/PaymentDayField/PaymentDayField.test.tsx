import { render, screen, userEvent } from "@testing-library/react-native";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { PaymentDayField } from "./PaymentDayField";
import type { PaymentDayFieldProps } from "./PaymentDayField";
import { paymentDayFieldStates } from "./PaymentDayField.states";

const draw = (props: PaymentDayFieldProps) =>
  render(
    <ThemeProvider scheme="light">
      <PaymentDayField {...props} />
    </ThemeProvider>,
  );

const pick = async (option: string) => {
  const user = userEvent.setup();
  await user.press(screen.getByTestId("payment-day"));
  await user.press(screen.getByRole("radio", { name: option }));
};

describe("PaymentDayField", () => {
  it("sets a day, and says nothing about shorter months for an early one", async () => {
    const onChange = jest.fn();
    await draw({ ...paymentDayFieldStates.notSet, onChange });
    await pick("Comes out on the 14th");
    expect(onChange).toHaveBeenCalledWith(14);
    expect(screen.queryByText("In a shorter month this is the last day.")).toBeNull();
  });

  it("takes the day off", async () => {
    const onChange = jest.fn();
    await draw({ ...paymentDayFieldStates.set, onChange });
    await pick("No payment date");
    expect(onChange).toHaveBeenCalledWith(null);
  });

  it("says what the 31st means in a shorter month", async () => {
    await draw(paymentDayFieldStates.endOfMonth);
    expect(screen.getByText("In a shorter month this is the last day.")).toBeOnTheScreen();
  });
});
