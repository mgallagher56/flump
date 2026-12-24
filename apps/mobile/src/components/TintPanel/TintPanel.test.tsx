import { fireEvent, render, screen } from "@testing-library/react-native";
import type { ComponentProps } from "react";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { Text } from "../Text/Text";
import { TintPanel } from "./TintPanel";
import { tintPanelStates as states } from "./TintPanel.states";

const show = (props: ComponentProps<typeof TintPanel>) =>
  render(
    <ThemeProvider scheme="light">
      <TintPanel {...props} />
    </ThemeProvider>,
  );

describe("TintPanel", () => {
  it("is a button only when it does something", async () => {
    const onPress = jest.fn();
    const props = { ...states.sky, children: <Text>Inside</Text>, testID: "panel" };
    await show(props);
    expect(screen.queryByRole("button")).toBeNull();
    await screen.unmount();
    await show({ ...props, onPress, accessibilityLabel: "Open it" });
    await fireEvent.press(screen.getByRole("button", { name: "Open it" }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("does nothing while it is disabled", async () => {
    const onPress = jest.fn();
    await show({ ...states.teal, onPress, disabled: true, accessibilityLabel: "Open it" });
    await fireEvent.press(screen.getByRole("button", { name: "Open it" }));
    expect(onPress).not.toHaveBeenCalled();
  });
});
