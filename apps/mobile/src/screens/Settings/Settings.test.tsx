import { act, render, screen, userEvent } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { memoryMotionPreferenceStore } from "../../device/motionPreference";
import { stringProp } from "../../testing/hostTree";
import { MotionProvider } from "../../theme/MotionProvider/MotionProvider";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { Settings } from "./Settings";

async function settings(store = memoryMotionPreferenceStore()) {
  await render(
    <ThemeProvider scheme="light">
      <MotionProvider store={store}>
        <Settings onOpen={jest.fn()} />
      </MotionProvider>
    </ThemeProvider>,
  );
  await act(async () => {});
  return store;
}

describe("Settings", () => {
  beforeEach(() => jest.useRealTimers());

  it("lists Profile, This phone, Security and Data, in that order, each opening its page", async () => {
    const onOpen = jest.fn();
    await render(
      <ThemeProvider scheme="light">
        <Settings onOpen={onOpen} />
      </ThemeProvider>,
    );
    const rows = screen.getAllByRole("link");
    expect(rows.map((r) => stringProp(r, "testID"))).toEqual([
      "settings-row-profile",
      "settings-row-phone",
      "settings-row-security",
      "settings-row-data",
    ]);
    expect(screen.getByRole("link", { name: "This phone" })).toBeOnTheScreen();
    const user = userEvent.setup();
    for (const row of rows) {
      await user.press(row);
    }
    expect(onOpen.mock.calls).toEqual([["profile"], ["phone"], ["security"], ["data"]]);
  });

  describe("the Motion card (A9)", () => {
    let systemReduced = false;
    beforeEach(() => {
      systemReduced = false;
      jest
        .spyOn(AccessibilityInfo, "isReduceMotionEnabled")
        .mockImplementation(() => Promise.resolve(systemReduced));
    });
    afterEach(() => jest.restoreAllMocks());

    it("is off by default, following the phone, and keeps the choice on this phone", async () => {
      const store = await settings();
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

    it("shows a stored choice as on", async () => {
      await settings(memoryMotionPreferenceStore(true));
      expect(
        screen.getByRole("switch", { name: "Reduce motion" }).props.accessibilityState,
      ).toMatchObject({ checked: true });
    });

    it("says so when the phone already asks for reduced motion", async () => {
      systemReduced = true;
      await settings();
      expect(screen.getByRole("switch", { name: "Reduce motion" }).props.accessibilityHint).toBe(
        "Your device already asks for reduced motion.",
      );
    });
  });
});
