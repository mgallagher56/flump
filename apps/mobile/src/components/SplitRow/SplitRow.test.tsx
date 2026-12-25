import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { SplitRow } from "./SplitRow";
import type { SplitRowProps } from "./SplitRow";
import { splitRowStates } from "./SplitRow.states";

const show = (props: SplitRowProps) =>
  render(
    <ThemeProvider scheme="light">
      <SplitRow {...props} />
    </ThemeProvider>,
  );

describe("SplitRow", () => {
  it("is one button that says the whole row, when it opens something", async () => {
    const onPress = jest.fn();
    await show({ ...splitRowStates.cost, onPress });
    const row = screen.getByRole("button", {
      name: "Dinner by the river, 19 Dec 2026, paid by Priya, paid as €58.00, £50.00, Your part £25.00",
    });
    await userEvent.setup().press(row);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("keeps its words apart from its button, and the button says which row it is for", async () => {
    const onPress = jest.fn();
    await show({
      ...splitRowStates.settle,
      action: { ...splitRowStates.settle.action, onPress },
      testID: "row",
    });
    expect(screen.getByTestId("row").props.accessibilityLabel).toBe("Priya pays you, £5.00");
    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: "Mark as paid: Priya pays you" }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("opens from its words and does its one thing from the button under them", async () => {
    const onPress = jest.fn();
    const onDone = jest.fn();
    const { deadline } = splitRowStates;
    await show({ ...deadline, onPress, action: { ...deadline.action, onPress: onDone } });
    const user = userEvent.setup();
    await user.press(screen.getByRole("button", { name: /^Mark as done: / }));
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onPress).not.toHaveBeenCalled();
    await user.press(screen.getByRole("button", { name: /^Confirmation statement, Due / }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("is plain words with nothing to press when it opens nothing", async () => {
    await show(splitRowStates.person);
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByLabelText("Tom, Left the group, Settled")).toBeOnTheScreen();
  });

  it.each(Object.entries(splitRowStates))("holds at 200% text: %s", async (_name, props) => {
    await expectHoldsAtDoubleText(<SplitRow {...props} />);
  });
});
