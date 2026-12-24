import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { ImportMonthRow } from "./ImportMonthRow";
import type { ImportMonthRowProps } from "./ImportMonthRow";
import { importMonthRowStates } from "./ImportMonthRow.states";

const draw = (props: ImportMonthRowProps) =>
  render(
    <ThemeProvider scheme="light">
      <ImportMonthRow {...props} />
    </ThemeProvider>,
  );

describe("ImportMonthRow", () => {
  it("names its tick by the account and the month, with the figure and what happens", async () => {
    const user = userEvent.setup();
    const onToggle = jest.fn();
    await draw({ ...importMonthRowStates.newMonth, onToggle });
    const box = screen.getByRole("checkbox", { name: "Easy access saver, October 2026" });
    expect(box.props.accessibilityState).toMatchObject({ checked: true });
    expect(screen.getByText("£4,500")).toBeOnTheScreen();
    expect(screen.getByText("New")).toBeOnTheScreen();
    await user.press(box);
    expect(onToggle).toHaveBeenCalledWith(false);
  });

  it("says what a replaced balance was, and that a left out one is skipped", async () => {
    await draw(importMonthRowStates.replaces);
    expect(screen.getByText("£4,500, was £4,480")).toBeOnTheScreen();
    expect(screen.getByText("Replaces")).toBeOnTheScreen();
    await screen.unmount();
    await draw(importMonthRowStates.leftOut);
    expect(screen.getByText("Skipped")).toBeOnTheScreen();
  });

  it("a balance that is already the same has nothing to tick", async () => {
    await draw(importMonthRowStates.unchanged);
    expect(screen.getByRole("checkbox", { disabled: true })).toBeOnTheScreen();
    expect(screen.getByText("No change")).toBeOnTheScreen();
  });

  it.each(Object.entries(importMonthRowStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<ImportMonthRow {...props} />);
  });
});
