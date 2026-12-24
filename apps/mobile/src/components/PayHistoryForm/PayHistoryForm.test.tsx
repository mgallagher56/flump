import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { PayHistoryForm } from "./PayHistoryForm";
import type { PayHistoryFormProps } from "./PayHistoryForm";
import { payHistoryFormStates } from "./PayHistoryForm.states";

const draw = (props: PayHistoryFormProps) =>
  render(
    <ThemeProvider scheme="light">
      <PayHistoryForm {...props} />
    </ThemeProvider>,
  );

const choose = async (list: string, option: string) => {
  const user = userEvent.setup();
  await user.press(screen.getByTestId(`pay-history-form-${list}`));
  await user.press(screen.getByRole("radio", { name: option }));
};
const save = () => userEvent.setup().press(screen.getByRole("button", { name: "Save" }));

describe("PayHistoryForm", () => {
  it("asks for an amount and a month before it saves", async () => {
    const onSave = jest.fn();
    await draw({ ...payHistoryFormStates.earlier, onSave });
    await save();
    expect(screen.getByText("Enter what you were paid.")).toBeOnTheScreen();
    expect(screen.getByText("Choose a month.")).toBeOnTheScreen();
    expect(onSave).not.toHaveBeenCalled();
    await userEvent.setup().type(screen.getByTestId("pay-history-form-amount"), "38000");
    await choose("month", "April");
    await choose("year", "2024");
    await save();
    expect(
      screen.getByText("You already have pay saved from this month. Choose another."),
    ).toBeOnTheScreen();
    await choose("year", "2023");
    await save();
    expect(onSave).toHaveBeenCalledWith({
      pay: { kind: "salary", amount: 38_000 },
      month: "2023-04",
      neededMonth: null,
    });
  });

  it("says nothing is wrong with a month while its year is still being picked", async () => {
    await draw(payHistoryFormStates.earlier);
    await save();
    expect(screen.getByText("Choose a month.")).toBeOnTheScreen();
    await choose("month", "April");
    expect(
      screen.queryByText("You already have pay saved from this month. Choose another."),
    ).toBeNull();
    expect(screen.queryByText("Choose a month.")).toBeNull();
    expect(screen.getByText("Enter what you were paid.")).toBeOnTheScreen();
  });

  it("asks when the pay held began first, when that is not known", async () => {
    await draw(payHistoryFormStates.monthNeeded);
    expect(screen.getByText("When your £45,000 a year began")).toBeOnTheScreen();
  });

  it("takes only a month for the pay held now, which cannot be removed", async () => {
    await draw(payHistoryFormStates.current);
    expect(screen.queryByTestId("pay-history-form-amount")).toBeNull();
    expect(screen.queryByRole("button", { name: "Remove" })).toBeNull();
    expect(
      screen.getByText("£45,000 a year. To change the amount, change your pay details."),
    ).toBeOnTheScreen();
  });

  it("asks only for take-home pay outside the UK", async () => {
    await draw({ ...payHistoryFormStates.earlier, ukRules: false });
    expect(screen.queryByTestId("pay-history-form-kind")).toBeNull();
    expect(screen.getByLabelText("Take-home pay, a month")).toBeOnTheScreen();
  });

  it("holds at 200% text", async () => {
    await expectHoldsAtDoubleText(<PayHistoryForm {...payHistoryFormStates.saved} />);
  });
});
