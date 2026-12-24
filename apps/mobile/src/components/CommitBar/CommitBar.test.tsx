import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { Text } from "../Text/Text";
import { CommitBar } from "./CommitBar";
import type { CommitBarProps } from "./CommitBar";
import { commitBarStates } from "./CommitBar.states";

const draw = (props: CommitBarProps) =>
  render(
    <ThemeProvider scheme="light">
      <CommitBar {...props} />
    </ThemeProvider>,
  );

describe("CommitBar", () => {
  it("says what saving will do, as a live region, above the one button that saves", async () => {
    const user = userEvent.setup();
    const onCommit = jest.fn();
    await draw({ ...commitBarStates.ready, onCommit });
    const summary = screen.getByTestId("commit-bar-summary");
    expect(summary.props.accessibilityLiveRegion).toBe("polite");
    expect(
      screen.getByText("10 new balances, 1 replaced, 2 unchanged, 3 skipped."),
    ).toBeOnTheScreen();
    await user.press(screen.getByRole("button", { name: "Save 11 monthly balances" }));
    expect(onCommit).toHaveBeenCalledTimes(1);
  });

  it("keeps another way out of the review under the save button", async () => {
    await draw({ ...commitBarStates.ready, secondary: <Text>Discard this import</Text> });
    expect(screen.getByText("Discard this import")).toBeOnTheScreen();
  });

  it("saves nothing while there is nothing to save or the plan is being checked", async () => {
    const user = userEvent.setup();
    const onCommit = jest.fn();
    await draw({ ...commitBarStates.nothingToSave, onCommit });
    await user.press(screen.getByRole("button", { name: "Nothing to save" }));
    expect(onCommit).not.toHaveBeenCalled();
    await screen.unmount();
    await draw({ ...commitBarStates.checking, onCommit });
    await user.press(screen.getByRole("button", { name: "Save 11 monthly balances" }));
    expect(onCommit).not.toHaveBeenCalled();
  });

  it("shows the saving label while it saves and takes no second press", async () => {
    const user = userEvent.setup();
    const onCommit = jest.fn();
    await draw({ ...commitBarStates.saving, onCommit });
    await user.press(screen.getByRole("button", { name: "Saving…" }));
    expect(onCommit).not.toHaveBeenCalled();
  });

  it.each(Object.entries(commitBarStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<CommitBar {...props} />);
  });
});
