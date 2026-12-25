import { render, screen, userEvent, within } from "@testing-library/react-native";
import { stringProp } from "../../testing/hostTree";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { SpaceSwitch } from "./SpaceSwitch";
import type { SpaceSwitchProps } from "./SpaceSwitch";
import { spaceSwitchStates } from "./SpaceSwitch.states";

const ui = (props: SpaceSwitchProps) => (
  <ThemeProvider scheme="light">
    <SpaceSwitch {...props} />
  </ThemeProvider>
);

async function open(props: SpaceSwitchProps) {
  const onSwitch = jest.fn();
  const user = userEvent.setup();
  await render(ui({ ...props, onSwitch }));
  await user.press(screen.getByTestId("space-switch"));
  return { onSwitch, user };
}

describe("SpaceSwitch", () => {
  it("names where you are, and marks it in the list of the two", async () => {
    await open(spaceSwitchStates.business);
    expect(
      screen.getByRole("button", { name: "Personal, Your own money", selected: false }),
    ).toBeOnTheScreen();
    expect(
      screen.getByRole("button", { name: "Acme Ltd, Your business", selected: true }),
    ).toBeOnTheScreen();
    expect(screen.getByText("Money in one never counts in the other.")).toBeOnTheScreen();
  });

  it("compact, draws no name, keeps it for screen readers and still opens the two", async () => {
    await render(ui(spaceSwitchStates.compact));
    expect(screen.queryByText("Personal")).toBeNull();
    const button = screen.getByTestId("space-switch");
    expect(stringProp(button, "accessibilityLabel")).toContain("Personal");
    await userEvent.setup().press(button);
    expect(screen.getByTestId("space-switch-business")).toBeOnTheScreen();
  });

  it("switches to the other one and closes", async () => {
    const { onSwitch, user } = await open(spaceSwitchStates.personal);
    await user.press(screen.getByTestId("space-switch-business"));
    expect(onSwitch).toHaveBeenCalledTimes(1);
    expect(onSwitch).toHaveBeenCalledWith("business");
    expect(screen.queryByTestId("space-switch-business")).toBeNull();
  });

  it("only closes when the one you are in is pressed", async () => {
    const { onSwitch, user } = await open(spaceSwitchStates.personal);
    await user.press(screen.getByTestId("space-switch-personal"));
    expect(onSwitch).not.toHaveBeenCalled();
    expect(screen.queryByTestId("space-switch-personal")).toBeNull();
  });

  it("keeps only Close at the foot, so large text leaves the room to the two", async () => {
    await open(spaceSwitchStates.personal);
    const list = within(screen.getByTestId("space-switch-sheet-list"));
    expect(list.getByTestId("space-switch-business")).toBeOnTheScreen();
    expect(list.getByText("Money in one never counts in the other.")).toBeOnTheScreen();
  });

  it("holds at 200% text, with a long name in full", async () => {
    await expectHoldsAtDoubleText(<SpaceSwitch {...spaceSwitchStates.longName} />);
  });
});
