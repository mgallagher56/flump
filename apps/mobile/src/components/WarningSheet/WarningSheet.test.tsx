import { act, render, screen, userEvent } from "@testing-library/react-native";
import { callProp } from "../../testing/hostTree";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { Text } from "../Text/Text";
import { WarningSheet } from "./WarningSheet";
import type { WarningSheetProps } from "./WarningSheet";
import { warningSheetStates } from "./WarningSheet.states";

const draw = (props: WarningSheetProps) =>
  render(
    <ThemeProvider scheme="light">
      <WarningSheet {...props} />
    </ThemeProvider>,
  );

describe("WarningSheet", () => {
  it("draws nothing while closed", async () => {
    await draw({ ...warningSheetStates.open, visible: false });
    expect(screen.queryByText("Delete 2 work log entries?")).toBeNull();
  });

  it("shows the title as a heading, the warning, and a danger button that says what it does", async () => {
    await draw(warningSheetStates.open);
    expect(screen.getByRole("header", { name: "Delete 2 work log entries?" })).toBeOnTheScreen();
    expect(screen.getByText("This deletes these entries from Flump.")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Delete and save" })).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeOnTheScreen();
  });

  it("confirms only from its own button, and cancels from Cancel or the back button", async () => {
    const user = userEvent.setup();
    const onConfirm = jest.fn();
    const onCancel = jest.fn();
    await draw({ ...warningSheetStates.open, onConfirm, onCancel });
    await user.press(screen.getByRole("button", { name: "Cancel" }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
    await user.press(screen.getByRole("button", { name: "Delete and save" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    await act(() => callProp(screen.getByTestId("warning-sheet"), "onRequestClose"));
    expect(onCancel).toHaveBeenCalledTimes(2);
  });

  it("while saving, shows the saving label, takes no press and cannot be dismissed", async () => {
    const user = userEvent.setup();
    const onConfirm = jest.fn();
    const onCancel = jest.fn();
    await draw({ ...warningSheetStates.saving, onConfirm, onCancel });
    await user.press(screen.getByRole("button", { name: "Saving…" }));
    await user.press(screen.getByRole("button", { name: "Cancel" }));
    expect(onConfirm).not.toHaveBeenCalled();
    expect(onCancel).not.toHaveBeenCalled();
    expect(screen.getByTestId("warning-sheet").props.onRequestClose).toBeUndefined();
  });

  it("keeps the sheet open and says what went wrong, in the sheet that was confirmed", async () => {
    await draw(warningSheetStates.failed);
    expect(screen.getByTestId("warning-sheet-error")).toBeOnTheScreen();
    expect(
      screen.getByText(
        "The changes could not be saved, so your records are as they were. Try again in a moment.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Delete and save" })).toBeOnTheScreen();
  });

  it("holds any content it is given", async () => {
    await draw({
      ...warningSheetStates.open,
      children: <Text>Every invoice prints the new business name.</Text>,
    });
    expect(screen.getByText("Every invoice prints the new business name.")).toBeOnTheScreen();
  });
});

describe("WarningSheet at 200% text", () => {
  it.each(Object.entries(warningSheetStates))("%s holds", async (_name, props) => {
    await expectHoldsAtDoubleText(<WarningSheet {...props} />);
  });
});
