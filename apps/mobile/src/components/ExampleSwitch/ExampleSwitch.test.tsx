import { EXAMPLE_WORDS } from "@flump/copy/example";
import { act, render, screen, userEvent } from "@testing-library/react-native";
import { BackHandler } from "react-native";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { ExampleSwitch } from "./ExampleSwitch";
import { exampleSwitchStates as states } from "./ExampleSwitch.states";

const show = (props: Partial<Parameters<typeof ExampleSwitch>[0]> = {}) =>
  render(
    <ThemeProvider scheme="light">
      <ExampleSwitch {...states.closed} {...props} />
    </ThemeProvider>,
  );

const mortgage = () => screen.getByRole("button", { name: EXAMPLE_WORDS.mortgage.name });

describe("ExampleSwitch", () => {
  it("opens and closes the chosen example's figures, and says which it is", async () => {
    const user = userEvent.setup();
    await show();
    expect(mortgage()).toBeSelected();
    expect(mortgage()).toBeCollapsed();
    await user.press(mortgage());
    expect(mortgage()).toBeExpanded();
    expect(screen.getByText(EXAMPLE_WORDS.mortgage.heading)).toBeOnTheScreen();
    await user.press(mortgage());
    expect(screen.queryByTestId("example-details")).toBeNull();
  });

  it("picks another example and closes the figures", async () => {
    const onPick = jest.fn();
    await show({ onPick, initiallyOpen: true });
    await userEvent.setup().press(screen.getByRole("button", { name: EXAMPLE_WORDS.renting.name }));
    expect(onPick).toHaveBeenCalledWith("renting");
    expect(screen.queryByTestId("example-details")).toBeNull();
  });

  it("closes the figures on Android's Back, which then leaves the page alone", async () => {
    const add = jest.spyOn(BackHandler, "addEventListener");
    await show({ initiallyOpen: true });
    await act(async () => {
      expect(add.mock.calls.at(-1)?.[1]({ type: "hardwareBackPress", timeStamp: 0 })).toBe(true);
    });
    expect(screen.queryByTestId("example-details")).toBeNull();
  });
});
