import { EXAMPLE_IDS } from "@flump/copy/example";
import { act, render, screen, userEvent } from "@testing-library/react-native";
import { BackHandler } from "react-native";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { ExamplePicker } from "./ExamplePicker";

const show = (props: Partial<Parameters<typeof ExamplePicker>[0]> = {}) =>
  render(
    <ThemeProvider scheme="light">
      <ExamplePicker offered={EXAMPLE_IDS} onPick={jest.fn()} onBack={jest.fn()} {...props} />
    </ThemeProvider>,
  );

describe("ExamplePicker", () => {
  it("shows only the examples on offer and picks one", async () => {
    const onPick = jest.fn();
    await show({ offered: ["renting"], onPick });
    expect(screen.queryByTestId("example-pick-mortgage")).toBeNull();
    await userEvent.setup().press(screen.getByTestId("example-pick-renting"));
    expect(onPick).toHaveBeenCalledWith("renting");
  });

  it("goes back to the sign-in screen on Android's Back, in place of closing the app", async () => {
    const onBack = jest.fn();
    const add = jest.spyOn(BackHandler, "addEventListener");
    await show({ onBack });
    await act(async () => {
      expect(add.mock.calls.at(-1)?.[1]({ type: "hardwareBackPress", timeStamp: 0 })).toBe(true);
    });
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});
