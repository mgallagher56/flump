import { fireEvent, render, screen } from "@testing-library/react-native";
import type { ComponentProps } from "react";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { HintRow } from "./HintRow";
import { hintRowStates as states } from "./HintRow.states";

const show = (props: ComponentProps<typeof HintRow>) =>
  render(
    <ThemeProvider scheme="light">
      <HintRow {...props} />
    </ThemeProvider>,
  );

describe("HintRow", () => {
  it("is a button when it goes somewhere", async () => {
    const onPress = jest.fn();
    await show({ ...states.goesSomewhere, onPress });
    await fireEvent.press(screen.getByRole("button", { name: /^None of these\?/ }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("is only words when it does not", async () => {
    await show(states.withStamp);
    expect(screen.getByText(states.withStamp.line)).toBeOnTheScreen();
    expect(screen.queryByRole("button")).toBeNull();
  });
});
