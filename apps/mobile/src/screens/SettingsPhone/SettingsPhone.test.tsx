import { HIDE_AMOUNTS } from "@flump/copy/settings";
import { spacing } from "@flump/tokens/native";
import { act, render, screen, userEvent } from "@testing-library/react-native";
import { useState } from "react";
import { AccessibilityInfo, Appearance } from "react-native";
import { ThemeSwitch } from "../../components/ThemeSwitch/ThemeSwitch";
import { memoryMotionPreferenceStore } from "../../device/motionPreference";
import { memoryThemePreferenceStore } from "../../device/themePreference";
import type { ThemePreferenceStore } from "../../device/themePreference";
import { stringProp } from "../../testing/hostTree";
import { HideAmountsChoiceContext } from "../../theme/hideAmounts";
import { MotionProvider } from "../../theme/MotionProvider/MotionProvider";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { SettingsPhone } from "./SettingsPhone";

const checked = () =>
  screen
    .getAllByRole("radio")
    .filter((r) => r.props.accessibilityState.checked)
    .map((r) => stringProp(r, "accessibilityLabel"));

async function phoneWithMotion(store = memoryMotionPreferenceStore()) {
  await render(
    <ThemeProvider store={memoryThemePreferenceStore("system")}>
      <MotionProvider store={store}>
        <SettingsPhone />
      </MotionProvider>
    </ThemeProvider>,
  );
  await act(async () => {});
  return store;
}

/** This phone with a working Hide amounts choice, as `HideAmountsProvider` gives it. */
function WithHideAmounts() {
  const [on, setOn] = useState(false);
  return (
    <HideAmountsChoiceContext.Provider value={{ on, setOn }}>
      <SettingsPhone />
    </HideAmountsChoiceContext.Provider>
  );
}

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

  it("the menu's switch and the rows write one choice and agree", async () => {
    await render(
      <ThemeProvider store={memoryThemePreferenceStore("system")}>
        <ThemeSwitch />
        <SettingsPhone />
      </ThemeProvider>,
    );
    const user = userEvent.setup();
    await user.press(screen.getByRole("radio", { name: "Light theme" }));
    expect(checked()).toEqual(["Light theme", "Light"]);
    await user.press(screen.getByRole("radio", { name: "Dark" }));
    expect(checked()).toEqual(["Dark theme", "Dark"]);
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
      const { props, children } = node as {
        props?: { testID?: string };
        children?: unknown;
      };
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

  it("switching Hide amounts keeps the same switch mounted, so focus stays on it (S18 follow-up)", async () => {
    await render(
      <ThemeProvider store={memoryThemePreferenceStore("system")}>
        <WithHideAmounts />
      </ThemeProvider>,
    );
    const toggle = screen.getByRole("switch", { name: HIDE_AMOUNTS.label });
    const user = userEvent.setup();
    await user.press(toggle);
    expect(screen.getByRole("switch", { name: HIDE_AMOUNTS.label })).toBe(toggle);
    expect(toggle.props.accessibilityState.checked).toBe(true);
    await user.press(toggle);
    expect(screen.getByRole("switch", { name: HIDE_AMOUNTS.label })).toBe(toggle);
    expect(toggle.props.accessibilityState.checked).toBe(false);
  });

  it("with no choice to make (outside the signed-in shell), no Hide amounts row", async () => {
    await render(
      <ThemeProvider store={memoryThemePreferenceStore("system")}>
        <SettingsPhone />
      </ThemeProvider>,
    );
    expect(screen.queryByRole("switch", { name: HIDE_AMOUNTS.label })).toBeNull();
  });

  describe("the Motion card (A9)", () => {
    let systemReduced = false;
    beforeEach(() => {
      systemReduced = false;
      jest
        .spyOn(AccessibilityInfo, "isReduceMotionEnabled")
        .mockImplementation(() => Promise.resolve(systemReduced));
    });

    it("is off by default, following the phone, and keeps the choice on this phone", async () => {
      const store = await phoneWithMotion();
      expect(screen.getByRole("header", { name: "Motion" })).toBeOnTheScreen();
      const toggle = screen.getByRole("switch", { name: "Reduce motion" });
      expect(toggle.props.accessibilityState).toMatchObject({ checked: false });
      expect(toggle.props.accessibilityHint).toBe(
        "Stops the slow movement of the decorative orbs in page headers. Your figures never move either way.",
      );
      await userEvent.setup().press(toggle);
      expect(store.read()).toBe(true);
      expect(
        screen.getByRole("switch", { name: "Reduce motion" }).props.accessibilityState,
      ).toMatchObject({ checked: true });
    });

    it("has the padding of the cards around it", async () => {
      await phoneWithMotion();
      expect(screen.getByTestId("settings-motion")).toHaveStyle({
        padding: spacing["density.cardPad"],
      });
    });

    it("shows a stored choice as on", async () => {
      await phoneWithMotion(memoryMotionPreferenceStore(true));
      expect(
        screen.getByRole("switch", { name: "Reduce motion" }).props.accessibilityState,
      ).toMatchObject({ checked: true });
    });

    it("says so when the phone already asks for reduced motion", async () => {
      systemReduced = true;
      await phoneWithMotion();
      expect(screen.getByRole("switch", { name: "Reduce motion" }).props.accessibilityHint).toBe(
        "Your device already asks for reduced motion.",
      );
    });
  });
});
