import { render, screen, userEvent } from "@testing-library/react-native";
import { Appearance } from "react-native";
import { AppHeader } from "../../components/AppHeader/AppHeader";
import { HIDE_AMOUNTS } from "../../copy/settings";
import { memoryThemePreferenceStore } from "../../device/themePreference";
import type { ThemePreferenceStore } from "../../device/themePreference";
import { stringProp } from "../../testing/hostTree";
import { HideAmountsChoiceContext } from "../../theme/hideAmounts";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { SettingsPhone } from "./SettingsPhone";

const checked = () =>
  screen
    .getAllByRole("radio")
    .filter((r) => r.props.accessibilityState.checked)
    .map((r) => stringProp(r, "accessibilityLabel"));

describe("SettingsPhone", () => {
  beforeEach(() => {
    jest.useRealTimers();
    jest.spyOn(Appearance, "setColorScheme").mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());

  it("three radio rows, System, Light and Dark, the stored one chosen and the choice stored", async () => {
    const store: ThemePreferenceStore = memoryThemePreferenceStore("dark");
    await render(
      <ThemeProvider store={store}>
        <SettingsPhone />
      </ThemeProvider>,
    );
    expect(screen.getAllByRole("radio").map((r) => stringProp(r, "accessibilityLabel"))).toEqual([
      "System",
      "Light",
      "Dark",
    ]);
    expect(checked()).toEqual(["Dark"]);
    await userEvent.setup().press(screen.getByRole("radio", { name: "System" }));
    expect(checked()).toEqual(["System"]);
    expect(store.read()).toBe("system");
  });

  it("the header's button and the rows write one choice and agree", async () => {
    await render(
      <ThemeProvider store={memoryThemePreferenceStore("system")}>
        <AppHeader title="This phone" />
        <SettingsPhone />
      </ThemeProvider>,
    );
    const user = userEvent.setup();
    await user.press(screen.getByTestId("header-theme"));
    expect(checked()).toEqual(["Light"]);
    await user.press(screen.getByRole("radio", { name: "Dark" }));
    expect(screen.getByTestId("header-theme").props.accessibilityLabel).toBe(
      "Colour theme: dark. Change to system",
    );
  });

  it("Hide amounts (E12 S18): a switch after the theme, off, that changes the choice at once", async () => {
    const setOn = jest.fn();
    await render(
      <ThemeProvider store={memoryThemePreferenceStore("system")}>
        <HideAmountsChoiceContext.Provider value={{ on: false, setOn }}>
          <SettingsPhone />
        </HideAmountsChoiceContext.Provider>
      </ThemeProvider>,
    );
    const toggle = screen.getByRole("switch", { name: HIDE_AMOUNTS.label });
    expect(toggle.props.accessibilityState.checked).toBe(false);
    const ids: Array<string> = [];
    const walk = (node: unknown) => {
      if (!node || typeof node !== "object") {
        return;
      }
      if (Array.isArray(node)) {
        return node.forEach(walk);
      }
      const { props, children } = node as { props?: { testID?: string }; children?: unknown };
      if (props?.testID === "settings-theme" || props?.testID === "hide-amounts-switch") {
        ids.push(props.testID);
      }
      walk(children);
    };
    walk(screen.toJSON());
    expect(ids).toEqual(["settings-theme", "hide-amounts-switch"]);
    await userEvent.setup().press(toggle);
    expect(setOn.mock.calls).toEqual([[true]]);
  });

  it("with no choice to make (outside the signed-in shell), no Hide amounts row", async () => {
    await render(
      <ThemeProvider store={memoryThemePreferenceStore("system")}>
        <SettingsPhone />
      </ThemeProvider>,
    );
    expect(screen.queryByRole("switch", { name: HIDE_AMOUNTS.label })).toBeNull();
  });
});
