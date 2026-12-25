import { setDeviceNoun } from "@flump/copy/device";
import { act, render, screen, userEvent, within } from "@testing-library/react-native";
import { useState } from "react";
import { AccessibilityInfo, Dimensions } from "react-native";
import { Button } from "../../components/Button/Button";
import { Text } from "../../components/Text/Text";
import { FocusedScreen } from "../../navigation/screenFocus";
import { stringProp } from "../../testing/hostTree";
import { layOutScreen } from "../../testing/pageWidth";
import { PAGE_COLUMN_MAX } from "../../theme/pageColumn";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { Settings } from "./Settings";
import type { SettingsPaneKey, SettingsProps } from "./Settings";

/** A change on a page held in the page until it is saved, as a typed value is. */
function Unsaved({ testID }: { testID: string }) {
  const [edits, setEdits] = useState(0);
  return <Button label={`Edits: ${edits}`} testID={testID} onPress={() => setEdits(edits + 1)} />;
}

/** A stand-in for each page shown beside the list, with a field to type in. */
const pane = (key: SettingsPaneKey) => (
  <>
    <Text>{`The ${key} page`}</Text>
    <Unsaved testID={`edit-${key}`} />
  </>
);

/** Settings with its pages beside the list on a wide page, laid out `width` wide. */
async function drawAt(width: number, props: Partial<SettingsProps> = {}) {
  const onOpen = jest.fn();
  await render(
    <ThemeProvider scheme="light">
      <Settings connectAiOpen onOpen={onOpen} pane={pane} {...props} />
    </ThemeProvider>,
  );
  await layOutScreen("settings", width);
  return onOpen;
}

const row = (name: string) => screen.getByRole("button", { name });
const paneShown = () =>
  screen
    .queryAllByTestId(/^settings-pane-/)
    .map((node) => stringProp(node, "testID")?.replace("settings-pane-", ""));

const withHousehold = (household: boolean, onOpen: SettingsProps["onOpen"]) => (
  <ThemeProvider scheme="light">
    <Settings connectAiOpen onOpen={onOpen} pane={pane} household={household} />
  </ThemeProvider>
);

describe("Settings", () => {
  beforeEach(() => jest.useRealTimers());

  it("names the device's own page for the device: This iPad on an iPad, This device on a large Android screen", async () => {
    for (const [noun, name] of [
      ["iPad", "This iPad"],
      ["device", "This device"],
    ] as const) {
      setDeviceNoun(noun);
      try {
        await render(
          <ThemeProvider scheme="light">
            <Settings connectAiOpen onOpen={jest.fn()} />
          </ThemeProvider>,
        );
        expect(screen.getByRole("link", { name })).toBeOnTheScreen();
        expect(screen.queryByRole("link", { name: "This phone" })).toBeNull();
      } finally {
        setDeviceNoun("phone");
      }
    }
  });

  it("leaves Connect AI out while its area is not open to the person", async () => {
    await drawAt(400, { connectAiOpen: false });
    expect(screen.getByTestId("settings-row-security")).toBeOnTheScreen();
    expect(screen.queryByTestId("settings-row-connect-ai")).toBeNull();
  });

  it("lists Household only for someone in one, and keeps it while its page is the one shown", async () => {
    await drawAt(400);
    expect(screen.queryByTestId("settings-row-household")).toBeNull();
    await screen.unmount();

    const onOpen = jest.fn();
    await render(withHousehold(true, onOpen));
    await layOutScreen("settings", 1000);
    await userEvent.setup().press(row("Household"));
    expect(paneShown()).toEqual(["household"]);
    // Left from the pane: the page stays, so it can say that it is done.
    await screen.rerender(withHousehold(false, onOpen));
    expect(paneShown()).toEqual(["household"]);
    // Narrowing then goes to the list: the household's own page would have nothing on it.
    await layOutScreen("settings", 839);
    expect(onOpen).not.toHaveBeenCalled();
    await layOutScreen("settings", 1000);
    await userEvent.setup().press(row("Data"));
    expect(screen.queryByTestId("settings-row-household")).toBeNull();
  });

  it("lists Plan straight after Security only while it is open, and opens its page", async () => {
    const onOpen = await drawAt(400, { plan: true });
    const ids = screen.getAllByRole("link").map((r) => stringProp(r, "testID"));
    expect(ids.slice(4)).toEqual([
      "settings-row-security",
      "settings-row-plan",
      "settings-row-data",
    ]);
    await userEvent.setup().press(screen.getByRole("link", { name: "Plan" }));
    expect(onOpen.mock.calls).toEqual([["plan"]]);
    await screen.unmount();
    await drawAt(400);
    expect(screen.queryByTestId("settings-row-plan")).toBeNull();
  });

  it("goes back to Preferences beside the list, and to the list when narrow, once Plan closes", async () => {
    const onOpen = jest.fn();
    const withPlan = (plan: boolean) => (
      <ThemeProvider scheme="light">
        <Settings connectAiOpen onOpen={onOpen} pane={pane} plan={plan} />
      </ThemeProvider>
    );
    await render(withPlan(true));
    await layOutScreen("settings", 1000);
    await userEvent.setup().press(row("Plan"));
    expect(paneShown()).toEqual(["plan"]);
    await screen.rerender(withPlan(false));
    expect(paneShown()).toEqual(["preferences"]);
    expect(row("Preferences")).toBeSelected();
    await layOutScreen("settings", 839);
    expect(onOpen).not.toHaveBeenCalled();
  });

  it("lists Preferences, What you use, This phone, Connect AI, Security and Data, in order, each opening its page", async () => {
    const onOpen = jest.fn();
    await render(
      <ThemeProvider scheme="light">
        <Settings connectAiOpen onOpen={onOpen} />
      </ThemeProvider>,
    );
    const rows = screen.getAllByRole("link");
    expect(rows.map((r) => stringProp(r, "testID"))).toEqual([
      "settings-row-preferences",
      "settings-row-what-you-use",
      "settings-row-phone",
      "settings-row-connect-ai",
      "settings-row-security",
      "settings-row-data",
    ]);
    expect(screen.queryByRole("link", { name: "Profile" })).toBeNull();
    expect(screen.getByRole("link", { name: "Preferences" })).toBeOnTheScreen();
    expect(screen.getByRole("link", { name: "This phone" })).toBeOnTheScreen();
    expect(screen.getByRole("link", { name: "Connect AI" })).toBeOnTheScreen();
    const user = userEvent.setup();
    for (const row of rows) {
      await user.press(row);
    }
    expect(onOpen.mock.calls).toEqual([
      ["preferences"],
      ["whatYouUse"],
      ["phone"],
      ["connectAi"],
      ["security"],
      ["data"],
    ]);
  });

  describe("on a wide page (tablet plan, piece 3)", () => {
    it("at 839 the phone's list opens each page; at 840 the list sits beside Preferences, selected", async () => {
      const onOpen = await drawAt(839);
      expect(screen.queryByTestId("settings-list-detail")).toBeNull();
      expect(screen.getAllByRole("link")).toHaveLength(6);
      expect(screen.queryAllByRole("button")).toHaveLength(0);
      await userEvent.setup().press(screen.getByRole("link", { name: "Data" }));
      expect(onOpen.mock.calls).toEqual([["data"]]);

      await layOutScreen("settings", 840);
      expect(screen.getByTestId("settings-list-detail")).toBeOnTheScreen();
      expect(paneShown()).toEqual(["preferences"]);
      const detail = within(screen.getByTestId("settings-pane-preferences"));
      expect(detail.getByRole("header", { name: "Preferences" })).toBeOnTheScreen();
      expect(detail.getByText("The preferences page")).toBeOnTheScreen();
      expect(row("Preferences")).toBeSelected();
      for (const name of ["What you use", "This phone", "Security", "Data"]) {
        expect(row(name)).not.toBeSelected();
      }
      // Connect AI opens on its own page there too: a link, never selected.
      expect(screen.getAllByRole("link").map((r) => stringProp(r, "testID"))).toEqual([
        "settings-row-connect-ai",
      ]);
    });

    it("its title keeps to the page's own column, so the two line up in a pane wider than it", async () => {
      // An iPad Pro on its side with the side menu collapsed: the pane is wider than 720.
      await drawAt(1303);
      const title = within(screen.getByTestId("settings-pane-preferences")).getByRole("header");
      expect(title).toHaveStyle({ width: "100%", maxWidth: PAGE_COLUMN_MAX, alignSelf: "center" });
    });

    it("a row picks its page in place, announced as selected; Connect AI still opens its own page", async () => {
      const onOpen = await drawAt(1024);
      const user = userEvent.setup();
      await user.press(row("Security"));
      expect(paneShown()).toEqual(["security"]);
      expect(row("Security")).toBeSelected();
      expect(row("Preferences")).not.toBeSelected();
      await user.press(row("Data"));
      expect(paneShown()).toEqual(["data"]);
      expect(screen.getByText("The data page")).toBeOnTheScreen();
      expect(onOpen).not.toHaveBeenCalled();
      await user.press(screen.getByRole("link", { name: "Connect AI" }));
      expect(onOpen.mock.calls).toEqual([["connectAi"]]);
      expect(row("Data")).toBeSelected();
    });

    it("picking a row moves screen-reader focus to the new page's heading, once; first draw does not", async () => {
      const focus = jest
        .spyOn(AccessibilityInfo, "setAccessibilityFocus")
        .mockImplementation(() => {});
      const focusEvent = jest
        .spyOn(AccessibilityInfo, "sendAccessibilityEvent")
        .mockImplementation(() => {});
      await drawAt(1024);
      const moves = () => focus.mock.calls.length + focusEvent.mock.calls.length;
      // Whatever the page itself moved on first draw is not this heading's.
      const before = moves();
      await userEvent.setup().press(row("Security"));
      expect(moves() - before).toBe(1);
      expect(
        within(screen.getByTestId("settings-pane-security")).getByRole("header", {
          name: "Security",
        }),
      ).toBeOnTheScreen();
      if (focusEvent.mock.calls.length) {
        expect(focusEvent.mock.calls.at(-1)?.[1]).toBe("focus");
      }
    });

    it("on an iPad, the device's page beside the list is headed This iPad", async () => {
      setDeviceNoun("iPad");
      try {
        await drawAt(1024);
        await userEvent.setup().press(row("This iPad"));
        expect(
          within(screen.getByTestId("settings-pane-phone")).getByRole("header", {
            name: "This iPad",
          }),
        ).toBeOnTheScreen();
      } finally {
        setDeviceNoun("phone");
      }
    });

    it("narrowing with a picked page opens that page, so the person stays on it; widening shows it again", async () => {
      const onOpen = await drawAt(1024);
      await userEvent.setup().press(row("Security"));
      await layOutScreen("settings", 839);
      expect(onOpen.mock.calls).toEqual([["security"]]);
      expect(screen.queryByTestId("settings-list-detail")).toBeNull();
      expect(screen.getAllByRole("link")).toHaveLength(6);
      // The last page picked shows by default when the page is wide again.
      await layOutScreen("settings", 840);
      expect(paneShown()).toEqual(["security"]);
      expect(row("Security")).toBeSelected();
      expect(onOpen).toHaveBeenCalledTimes(1);
    });

    it("narrowing with nothing picked stays on the list: Preferences was only shown, never chosen", async () => {
      const onOpen = await drawAt(1024);
      await layOutScreen("settings", 839);
      expect(onOpen).not.toHaveBeenCalled();
      expect(screen.getAllByRole("link")).toHaveLength(6);
    });

    it("known: a value typed in a pane and not saved is not carried to the page opened on narrowing", async () => {
      // The page opened on narrowing is drawn afresh (docs/app_functionality.md, Settings).
      await drawAt(1024);
      await userEvent.setup().press(row("Preferences"));
      await userEvent.setup().press(screen.getByTestId("edit-preferences"));
      expect(screen.getByRole("button", { name: "Edits: 1" })).toBeOnTheScreen();
      await layOutScreen("settings", 839);
      expect(screen.queryByTestId("edit-preferences")).toBeNull();
      await layOutScreen("settings", 840);
      expect(screen.getByRole("button", { name: "Edits: 0" })).toBeOnTheScreen();
    });

    it("with no pages to show beside it, the list at 840 is the phone's list", async () => {
      const onOpen = await drawAt(1024, { pane: undefined });
      expect(screen.queryByTestId("settings-list-detail")).toBeNull();
      expect(screen.getAllByRole("link")).toHaveLength(6);
      await userEvent.setup().press(screen.getByRole("link", { name: "Security" }));
      expect(onOpen.mock.calls).toEqual([["security"]]);
    });
  });
});

/** Whether Settings is in front, as the navigator would say (`FocusedScreen`). */
const mockFocus = { value: true };
jest.mock("expo-router", () => ({
  ...jest.requireActual<typeof import("expo-router")>("expo-router"),
  useIsFocused: () => mockFocus.value,
}));

const windowAt = (width: number) =>
  act(async () => {
    Dimensions.set({ window: { width, height: 1000, scale: 2, fontScale: 1 } });
  });
const settings = (onOpen: SettingsProps["onOpen"]) => (
  <ThemeProvider scheme="light">
    <FocusedScreen>
      <Settings connectAiOpen onOpen={onOpen} pane={pane} />
    </FocusedScreen>
  </ThemeProvider>
);

describe("Settings turned while a page opened from a pane covers it (device pass, 20 December 2026)", () => {
  const originalWindow = Dimensions.get("window");
  beforeEach(() => {
    mockFocus.value = true;
  });
  afterEach(async () => {
    await windowAt(originalWindow.width);
  });

  it("does not push the picked page when the narrowing only reaches it on Back", async () => {
    const onOpen = jest.fn();
    const view = await render(settings(onOpen));
    await windowAt(1024);
    await layOutScreen("settings", 1024);
    await userEvent.setup().press(row("Data"));
    // Delete account opens over Settings, then the iPad turns upright: the window's size reaches
    // the covered page, its own layout does not.
    mockFocus.value = false;
    await view.rerender(settings(onOpen));
    await windowAt(768);
    // Back brings Settings forward and its layout finally narrows.
    mockFocus.value = true;
    await view.rerender(settings(onOpen));
    await layOutScreen("settings", 768);
    expect(onOpen).not.toHaveBeenCalled();
    expect(screen.getAllByRole("link")).toHaveLength(6);
  });

  it("still opens the picked page when the window narrows with Settings in front", async () => {
    const onOpen = jest.fn();
    await render(settings(onOpen));
    await windowAt(1024);
    await layOutScreen("settings", 1024);
    await userEvent.setup().press(row("Data"));
    await windowAt(768);
    await layOutScreen("settings", 768);
    expect(onOpen.mock.calls).toEqual([["data"]]);
  });
});
