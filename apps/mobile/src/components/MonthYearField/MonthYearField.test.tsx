import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { MonthYearField } from "./MonthYearField";
import type { MonthYearFieldProps } from "./MonthYearField";
import { monthYearFieldStates } from "./MonthYearField.states";

const draw = (props: MonthYearFieldProps) =>
  render(
    <ThemeProvider scheme="light">
      <MonthYearField {...props} />
    </ThemeProvider>,
  );

const choose = async (list: string, option: string) => {
  const user = userEvent.setup();
  await user.press(screen.getByTestId(list));
  await user.press(screen.getByRole("radio", { name: option }));
};

describe("MonthYearField", () => {
  it("gives a picked month the year its page chooses, and offers no year before it", async () => {
    const onChange = jest.fn();
    await draw({ ...monthYearFieldStates.empty, onChange });
    expect(screen.queryByTestId("month-year-year")).toBeNull();
    await choose("month-year-month", "March");
    expect(onChange).toHaveBeenCalledWith("2026-03");
  });

  it("changes the year alone, and clears both together", async () => {
    const onChange = jest.fn();
    await draw({ ...monthYearFieldStates.picked, onChange });
    await choose("month-year-year", "2024");
    expect(onChange).toHaveBeenLastCalledWith("2024-04");
    await choose("month-year-month", "Choose a month");
    expect(onChange).toHaveBeenLastCalledWith(null);
  });

  it("holds at 200% text", async () => {
    await expectHoldsAtDoubleText(<MonthYearField {...monthYearFieldStates.wrong} />);
  });
});
