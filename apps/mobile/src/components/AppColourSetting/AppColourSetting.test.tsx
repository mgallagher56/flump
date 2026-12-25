import { appColours } from "@flump/tokens/app-colours";
import { render, screen, userEvent } from "@testing-library/react-native";
import { stringProp } from "../../testing/hostTree";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { AppColourSetting } from "./AppColourSetting";
import type { AppColourSettingProps } from "./AppColourSetting";
import { appColourSettingStates } from "./AppColourSetting.states";

const show = async (props: AppColourSettingProps) => {
  const onChange = jest.fn();
  const onOpenPlus = jest.fn();
  const ui = (colour: AppColourSettingProps["colour"]) => (
    <ThemeProvider scheme="light">
      <AppColourSetting {...props} colour={colour} onChange={onChange} onOpenPlus={onOpenPlus} />
    </ThemeProvider>
  );
  await render(ui(props.colour));
  const rerender = (colour: AppColourSettingProps["colour"]) => screen.rerender(ui(colour));
  return { onChange, onOpenPlus, rerender, user: userEvent.setup() };
};
const choice = (name: string) => screen.getByRole("radio", { name });

describe("AppColourSetting", () => {
  beforeEach(() => jest.useRealTimers());

  it("offers six colours and your own, and gives the one pressed, mint as none", async () => {
    const { onChange, user } = await show(appColourSettingStates.plus);
    expect(screen.getAllByRole("radio").map((r) => stringProp(r, "accessibilityLabel"))).toEqual([
      "Mint",
      "Sky",
      "Cobalt",
      "Violet",
      "Orchid",
      "Rose",
      "Your own",
    ]);
    expect(choice("Violet").props.accessibilityState).toMatchObject({ checked: true });
    await user.press(choice("Orchid"));
    await user.press(choice("Mint"));
    expect(onChange.mock.calls).toEqual([["orchid"], [null]]);
    expect(screen.queryByTestId("settings-colour-plus-link")).toBeNull();
  });

  it("opens the wheel for your own colour, and saves from its button", async () => {
    const { onChange, user } = await show(appColourSettingStates.plus);
    expect(screen.queryByTestId("own-colour-picker")).toBeNull();
    await user.press(choice("Your own"));
    expect(onChange).not.toHaveBeenCalled();
    await user.press(screen.getByRole("button", { name: "Use this colour" }));
    expect(onChange.mock.calls).toEqual([[appColours.violet.swatch[1]]]);
  });

  it("keeps your own colour to go back to while a named one is tried", async () => {
    const { onChange, rerender, user } = await show(appColourSettingStates.own);
    expect(choice("Your own").props.accessibilityState).toMatchObject({ checked: true });
    await user.press(choice("Sky"));
    await rerender("sky");
    expect(screen.queryByTestId("own-colour-picker")).toBeNull();
    await user.press(choice("Your own"));
    await user.press(screen.getByRole("button", { name: "Use this colour" }));
    expect(onChange.mock.calls).toEqual([["sky"], [appColourSettingStates.own.colour]]);
  });

  it("without Plus keeps every colour but mint waiting, and opens the plan", async () => {
    const { onChange, onOpenPlus, user } = await show(appColourSettingStates.free);
    expect(choice("Mint").props.accessibilityState).toMatchObject({ checked: true });
    expect(choice("Sky").props.accessibilityState).toMatchObject({ disabled: true });
    await user.press(choice("Sky"));
    expect(onChange).not.toHaveBeenCalled();
    await user.press(screen.getByRole("link", { name: "See Flump Plus" }));
    expect(onOpenPlus).toHaveBeenCalledTimes(1);
  });
});
