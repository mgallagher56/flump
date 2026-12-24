import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { DueMonthsField } from "./DueMonthsField";
import type { DueMonthsFieldProps } from "./DueMonthsField";
import { dueMonthsFieldStates } from "./DueMonthsField.states";

const draw = (props: DueMonthsFieldProps) =>
  render(
    <ThemeProvider scheme="light">
      <DueMonthsField {...props} />
    </ThemeProvider>,
  );

describe("DueMonthsField", () => {
  it("says which months are picked, and picks and unpicks in calendar order", async () => {
    const onChange = jest.fn();
    await draw({ ...dueMonthsFieldStates.picked, onChange });
    const march = screen.getByRole("checkbox", { name: "Paid in March" });
    expect(march.props.accessibilityState).toMatchObject({ checked: true });
    const user = userEvent.setup();
    await user.press(screen.getByRole("checkbox", { name: "Paid in June" }));
    expect(onChange).toHaveBeenLastCalledWith([3, 6, 9]);
    await user.press(march);
    expect(onChange).toHaveBeenLastCalledWith([9]);
  });

  it("takes no press while the entry saves", async () => {
    const onChange = jest.fn();
    await draw({ ...dueMonthsFieldStates.saving, onChange });
    await userEvent.setup().press(screen.getByRole("checkbox", { name: "Paid in June" }));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("holds at 200% text", async () => {
    await expectHoldsAtDoubleText(<DueMonthsField {...dueMonthsFieldStates.picked} />);
  });
});
