import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { BudgetMonthField } from "./BudgetMonthField";
import type { BudgetMonthFieldProps } from "./BudgetMonthField";
import { budgetMonthFieldStates } from "./BudgetMonthField.states";

const draw = (props: BudgetMonthFieldProps) =>
  render(
    <ThemeProvider scheme="light">
      <BudgetMonthField {...props} />
    </ThemeProvider>,
  );

const pick = async (list: string, option: string) => {
  const user = userEvent.setup();
  await user.press(screen.getByTestId(list));
  await user.press(screen.getByRole("radio", { name: option }));
};

describe("BudgetMonthField", () => {
  it("fills in the year a month next falls in, and offers no year before one is picked", async () => {
    const onChange = jest.fn();
    await draw({ ...budgetMonthFieldStates.empty, onChange });
    expect(screen.queryByTestId("month-field-year")).toBeNull();
    await pick("month-field-month", "March");
    expect(onChange).toHaveBeenCalledWith("2027-03");
  });

  it.each([
    [true, "2027-01"],
    [false, "2026-01"],
  ])("with ahead %s, January picked over December 2026 gives %s", async (ahead, picked) => {
    const onChange = jest.fn();
    const today = "2026-12";
    await draw({ ...budgetMonthFieldStates.picked, value: today, today, ahead, onChange });
    await pick("month-field-month", "January");
    expect(onChange).toHaveBeenLastCalledWith(picked);
  });

  it("changes the year alone, and clears both with No month", async () => {
    const onChange = jest.fn();
    await draw({ ...budgetMonthFieldStates.picked, onChange });
    await pick("month-field-year", "2029");
    expect(onChange).toHaveBeenLastCalledWith("2029-09");
    await pick("month-field-month", "No month");
    expect(onChange).toHaveBeenLastCalledWith(null);
  });

  it("says what is wrong with the month as its name", async () => {
    await draw(budgetMonthFieldStates.wrong);
    expect(
      screen.getByRole("button", {
        name: "Starts, month, September. There is already a change in this month.",
      }),
    ).toBeOnTheScreen();
  });

  it("holds at 200% text", async () => {
    await expectHoldsAtDoubleText(<BudgetMonthField {...budgetMonthFieldStates.wrong} />);
  });
});
