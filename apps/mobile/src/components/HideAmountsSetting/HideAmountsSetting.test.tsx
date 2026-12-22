import { HIDE_AMOUNTS } from "@flump/copy/settings";
import { render, screen, userEvent } from "@testing-library/react-native";
import { Platform } from "react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { HideAmountsSetting } from "./HideAmountsSetting";
import type { HideAmountsSettingProps } from "./HideAmountsSetting";
import { hideAmountsSettingStates } from "./HideAmountsSetting.states";

async function show(props: Partial<HideAmountsSettingProps> = {}) {
  const onChange = jest.fn();
  await render(
    <ThemeProvider scheme="light">
      <HideAmountsSetting value={false} onChange={onChange} {...props} />
    </ThemeProvider>,
  );
  return onChange;
}

const toggle = () => screen.getByRole("switch", { name: HIDE_AMOUNTS.label });

describe("HideAmountsSetting (E12 S18)", () => {
  beforeEach(() => jest.useRealTimers());

  it("a named switch, off, whose hint says what it hides and what stays readable", async () => {
    const onChange = await show();
    expect(toggle().props.accessibilityState.checked).toBe(false);
    expect(toggle().props.accessibilityHint).toBe(HIDE_AMOUNTS.hint);
    expect(screen.getByText(HIDE_AMOUNTS.hint)).toBeOnTheScreen();
    await userEvent.setup().press(toggle());
    expect(onChange.mock.calls).toEqual([[true]]);
  });

  it("on: turning it off asks to change to false", async () => {
    const onChange = await show({ value: true });
    expect(toggle().props.accessibilityState.checked).toBe(true);
    await userEvent.setup().press(toggle());
    expect(onChange.mock.calls).toEqual([[false]]);
  });

  it.each([
    ["android", true],
    ["ios", false],
  ] as const)("on %s, says screenshots and the switcher card while on: %s", async (os, shown) => {
    jest.replaceProperty(Platform, "OS", os);
    await show();
    expect(screen.queryByText(HIDE_AMOUNTS.screenshotsOff) !== null).toBe(shown);
    jest.restoreAllMocks();
  });

  it.each(Object.entries(hideAmountsSettingStates))("%s holds at 200%% text", async (_n, props) => {
    await expectHoldsAtDoubleText(<HideAmountsSetting {...props} />);
  });
});
