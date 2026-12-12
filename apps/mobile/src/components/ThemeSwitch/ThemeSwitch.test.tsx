import { dark, light } from "@flump/tokens/native";
import { render, screen, userEvent, within } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import type { ViewStyle } from "react-native";
import { memoryThemePreferenceStore } from "../../device/themePreference";
import { stringProp } from "../../testing/hostTree";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { ThemeSwitch } from "./ThemeSwitch";
import { themeSwitchStates } from "./ThemeSwitch.states";

const HIDDEN = { includeHiddenElements: true } as const;

const radios = () => screen.getAllByRole("radio");

describe("ThemeSwitch", () => {
  beforeEach(() => jest.useRealTimers());

  it("is web's Colour theme group: System, Light and Dark theme, 48 point radios in order", async () => {
    await render(
      <ThemeProvider store={memoryThemePreferenceStore("system")}>
        <ThemeSwitch />
      </ThemeProvider>,
    );
    // Not `accessible` itself (as OptionList), which would make one element of it on iOS: by id.
    const group = screen.getByTestId("theme-switch");
    expect([group.props.accessibilityRole, group.props.accessibilityLabel]).toEqual([
      "radiogroup",
      "Colour theme",
    ]);
    expect(radios().map((r) => stringProp(r, "accessibilityLabel"))).toEqual([
      "System theme",
      "Light theme",
      "Dark theme",
    ]);
    expect(radios().map((r) => stringProp(r, "accessibilityHint"))).toEqual([
      "1 of 3",
      "2 of 3",
      "3 of 3",
    ]);
    for (const radio of radios()) {
      expect(StyleSheet.flatten(radio.props.style)).toMatchObject({
        minHeight: 48,
        minWidth: 48,
      });
    }
    // Web's icons: Monitor, Sun, Moon.
    for (const id of ["system", "light", "dark"]) {
      expect(screen.getByTestId(`theme-switch-${id}-icon`, HIDDEN)).toBeTruthy();
    }
    // The words show and stay readable inside the group, so its name is heard (OptionList).
    expect(within(group).getByText("Colour theme")).toBeOnTheScreen();
  });

  it("marks the stored choice and writes a new one, and the app draws in it", async () => {
    const store = memoryThemePreferenceStore("light");
    const view = await render(
      <ThemeProvider store={store}>
        <ThemeSwitch />
      </ThemeProvider>,
    );
    const checked = () =>
      radios()
        .filter((r) => r.props.accessibilityState.checked)
        .map((r) => stringProp(r, "accessibilityLabel"));
    expect(checked()).toEqual(["Light theme"]);
    await userEvent.setup().press(screen.getByRole("radio", { name: "Dark theme" }));
    expect(checked()).toEqual(["Dark theme"]);
    expect(store.read()).toBe("dark");
    const chosen = StyleSheet.flatten(
      screen.getByTestId("theme-switch-dark").props.style,
    ) as ViewStyle;
    expect(chosen.backgroundColor).toBe(dark.colors["surface.card"]);
    await view.unmount();
  });

  it("pressing the chosen one changes nothing", async () => {
    const store = memoryThemePreferenceStore("dark");
    const write = jest.spyOn(store, "write");
    await render(
      <ThemeProvider store={store}>
        <ThemeSwitch />
      </ThemeProvider>,
    );
    await userEvent.setup().press(screen.getByRole("radio", { name: "Dark theme" }));
    expect(write).not.toHaveBeenCalled();
    expect(store.read()).toBe("dark");
  });

  it("the chosen segment is raised on the card colour, the others sit in the track", async () => {
    await render(
      <ThemeProvider scheme="light" store={memoryThemePreferenceStore("system")}>
        <ThemeSwitch />
      </ThemeProvider>,
    );
    const style = (id: string) =>
      StyleSheet.flatten(screen.getByTestId(`theme-switch-${id}`).props.style) as ViewStyle;
    expect(style("system").backgroundColor).toBe(light.colors["surface.card"]);
    expect(style("light").backgroundColor).toBeUndefined();
  });

  it.each(Object.entries(themeSwitchStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<ThemeSwitch {...props} />);
  });
});
