import { dark, light } from "@flump/tokens/native";
import { render, screen, userEvent } from "@testing-library/react-native";
import { Dimensions, StyleSheet } from "react-native";
import { memoryThemePreferenceStore } from "../../device/themePreference";
import { stringProp } from "../../testing/hostTree";
import { viewStyle } from "../../testing/styles";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { ThemeSwitch } from "./ThemeSwitch";
import { themeSwitchStates } from "./ThemeSwitch.states";

const HIDDEN = { includeHiddenElements: true } as const;

const radios = () => screen.getAllByRole("radio");

const checked = () =>
  radios()
    .filter((r) => r.props.accessibilityState.checked)
    .map((r) => stringProp(r, "accessibilityLabel"));

const segmentStyle = (id: string) =>
  viewStyle(screen.getByTestId(`theme-switch-${id}-face`).props.style);

describe("ThemeSwitch", () => {
  beforeEach(() => jest.useRealTimers());
  afterEach(() => jest.restoreAllMocks());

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
    // No words beside it (owner, 25 December 2026).
    expect(screen.queryByText("Colour theme")).toBeNull();
  });

  it("marks the stored choice and writes a new one, and the app draws in it", async () => {
    const store = memoryThemePreferenceStore("light");
    const view = await render(
      <ThemeProvider store={store}>
        <ThemeSwitch />
      </ThemeProvider>,
    );
    expect(checked()).toEqual(["Light theme"]);
    await userEvent.setup().press(screen.getByRole("radio", { name: "Dark theme" }));
    expect(checked()).toEqual(["Dark theme"]);
    expect(store.read()).toBe("dark");
    expect(segmentStyle("dark").backgroundColor).toBe(dark.colors["surface.card"]);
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
    expect(segmentStyle("system").backgroundColor).toBe(light.colors["surface.card"]);
    expect(segmentStyle("light").backgroundColor).toBeUndefined();
  });

  it.each([
    [1, 16],
    [2, 32],
  ])("at text size %i its icons are %i points", async (fontScale, side) => {
    jest
      .spyOn(Dimensions, "get")
      .mockReturnValue({ width: 1180, height: 820, scale: 2, fontScale });
    await render(
      <ThemeProvider scheme="light">
        <ThemeSwitch {...themeSwitchStates.default} />
      </ThemeProvider>,
    );
    expect(screen.getByTestId("theme-switch-light-icon", HIDDEN)).toHaveStyle({
      width: side,
      height: side,
    });
  });
});
