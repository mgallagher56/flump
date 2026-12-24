import { act, render, screen, userEvent } from "@testing-library/react-native";
import { useContext } from "react";
import { Keyboard } from "react-native";
import type { KeyboardEvent } from "react-native";
import { Text } from "../components/Text/Text";
import { ThemeProvider } from "../theme/ThemeProvider/ThemeProvider";
import { ExampleContext } from "./exampleMode";
import type { ExampleMode } from "./exampleMode";
import {
  QuickActionsRoomContext,
  QuickActionsRoomFilledContext,
  QuickActionsScrollContext,
  usePlusHeld,
} from "./pageActions";
import { QuickActionsHost } from "./quickActionsHost";
import { ShellContext } from "./shell";
import type { Shell } from "./shell";
import { SidebarMenuContext } from "./sidebarMenu";
import type { SidebarMenu, SidebarMenuRegistry } from "./sidebarMenu";
import { SidebarModeContext } from "./sidebarMode";

jest.mock("./phoneTabs", () => ({
  usePhoneTabs: () => ({ profile: { data: undefined }, waiting: false }),
}));
jest.mock("./quickActions", () => ({
  ...jest.requireActual<typeof import("./quickActions")>("./quickActions"),
  useOpenQuickAction: () => jest.fn(),
  openQuickActionsSettings: jest.fn(),
}));

const shellWith = (offline: boolean): Shell => ({
  offline,
  signOut: jest.fn(),
  retry: jest.fn(),
  marketingOrigin: "https://example.test",
  webAppOrigin: null,
});

const host = (offline: boolean) => (
  <ThemeProvider scheme="light">
    <ShellContext.Provider value={shellWith(offline)}>
      <QuickActionsHost under={80}>
        <Text>Page</Text>
      </QuickActionsHost>
    </ShellContext.Provider>
  </ThemeProvider>
);

const plus = () => screen.queryByRole("button", { name: "Quick actions" });
const shownPlus = () => screen.getByRole("button", { name: "Quick actions" });
/** The pages under the plus, hidden from screen readers while its menu is open. */
const pages = () => screen.getByTestId("quick-actions-host-page", { includeHiddenElements: true });

/** Holds the keyboard listeners the host adds, to show and hide the keyboard by hand. */
function fakeKeyboard() {
  const listeners = new Map<string, (e: KeyboardEvent) => void>();
  jest.spyOn(Keyboard, "isVisible").mockReturnValue(false);
  jest.spyOn(Keyboard, "addListener").mockImplementation((name, fn) => {
    listeners.set(name, fn);
    return { remove: jest.fn() };
  });
  const emit = async (show: boolean) => {
    const names = show
      ? ["keyboardWillShow", "keyboardDidShow"]
      : ["keyboardWillHide", "keyboardDidHide"];
    const listener = names.map((name) => listeners.get(name)).find(Boolean);
    await act(async () =>
      listener?.({
        duration: 0,
        easing: "keyboard",
        endCoordinates: { height: 300, screenX: 0, screenY: 500, width: 400 },
        startCoordinates: { height: 0, screenX: 0, screenY: 800, width: 400 },
        isEventFromThisApp: true,
      }),
    );
  };
  return { emit };
}

const plusLayer = () =>
  screen.getByTestId("quick-actions-plus-layer", { includeHiddenElements: true });

/** A page that reports its scrolling as `Screen` does: down a little, then back up. */
const ScrollingPage = () => {
  const report = useContext(QuickActionsScrollContext);
  const down = () => {
    report?.(0);
    report?.(40);
  };
  return (
    <>
      <Text onPress={down}>Scroll down</Text>
      <Text onPress={() => report?.(10)}>Scroll up</Text>
    </>
  );
};

/** A page showing a step by step task of its own, or not. */
function TaskPage({ held }: { held: boolean }) {
  usePlusHeld(held);
  return <Room />;
}

const taskHost = (held: boolean, under: number | null = 80) => (
  <ThemeProvider scheme="light">
    <ShellContext.Provider value={shellWith(false)}>
      <QuickActionsHost under={under}>
        <TaskPage held={held} />
      </QuickActionsHost>
    </ShellContext.Provider>
  </ThemeProvider>
);

const IN_EXAMPLE: ExampleMode = {
  id: "renting",
  offered: ["renting", "mortgage"],
  pick: jest.fn(),
  createAccount: jest.fn(),
};

/** Whether something runs across the room under the page, as the page reads it. */
function Filled() {
  return <Text testID="filled">{String(useContext(QuickActionsRoomFilledContext))}</Text>;
}

/** Its tab bar is not measured yet, so the switch, which needs a real route, is not drawn. */
const hostIn = (example: ExampleMode | null) => (
  <ThemeProvider scheme="light">
    <ShellContext.Provider value={shellWith(false)}>
      <ExampleContext.Provider value={example}>
        <QuickActionsHost under={null}>
          <Filled />
        </QuickActionsHost>
      </ExampleContext.Provider>
    </ShellContext.Provider>
  </ThemeProvider>
);

describe("QuickActionsHost", () => {
  afterEach(() => jest.restoreAllMocks());

  it("moves the plus out of the way as its page scrolls down, and back as it turns", async () => {
    fakeKeyboard();
    await render(
      <ThemeProvider scheme="light">
        <ShellContext.Provider value={shellWith(false)}>
          <QuickActionsHost under={80}>
            <ScrollingPage />
          </QuickActionsHost>
        </ShellContext.Provider>
      </ThemeProvider>,
    );
    await userEvent.press(screen.getByText("Scroll down"));
    expect(plusLayer().props.pointerEvents).toBe("none");
    await userEvent.press(screen.getByText("Scroll up"));
    expect(plusLayer().props.pointerEvents).toBe("box-none");
  });

  it("tells the page that the switch between examples fills the plus's room", async () => {
    fakeKeyboard();
    const view = await render(hostIn(null));
    expect(screen.getByTestId("filled")).toHaveTextContent("false");
    await view.rerender(hostIn(IN_EXAMPLE));
    expect(screen.getByTestId("filled")).toHaveTextContent("true");
  });

  it("no plus, and no room for one, while the page shows a step by step task", async () => {
    fakeKeyboard();
    const view = await render(taskHost(true));
    expect(plus()).toBeNull();
    expect(screen.getByTestId("room")).toHaveTextContent("0");
    await view.rerender(taskHost(false));
    expect(plus()).not.toBeNull();
    // A task that starts with the menu open closes it.
    await userEvent.setup().press(shownPlus());
    await view.rerender(taskHost(true));
    expect(pages()).toHaveProp("accessibilityElementsHidden", false);
    await view.rerender(taskHost(false));
    expect(shownPlus().props.accessibilityState).toMatchObject({ expanded: false });
  });

  it("waits to draw the plus until what it sits on is measured, with its room already kept", async () => {
    fakeKeyboard();
    const view = await render(taskHost(false, null));
    expect(plus()).toBeNull();
    expect(screen.getByTestId("room")).toHaveTextContent("68");
    await view.rerender(taskHost(false, 80));
    expect(plus()).toHaveStyle({ bottom: 92 });
    expect(screen.getByTestId("room")).toHaveTextContent("68");
  });

  it("draws the plus 12 points above what it sits on, as web's 12px gap", async () => {
    fakeKeyboard();
    await render(host(false));
    // under (80) plus the gap (spacing token 3, 12 points).
    expect(plus()).toHaveStyle({ bottom: 92 });
  });

  it("an open menu does not outlive the plus: back online, the plus is closed and the page is read", async () => {
    fakeKeyboard();
    const view = await render(host(false));
    await userEvent.setup().press(shownPlus());
    expect(shownPlus().props.accessibilityState).toMatchObject({ expanded: true });
    expect(pages()).toHaveProp("accessibilityElementsHidden", true);

    // Offline hides the plus while its menu is open.
    await view.rerender(host(true));
    expect(plus()).toBeNull();
    expect(pages()).toHaveProp("accessibilityElementsHidden", false);

    await view.rerender(host(false));
    expect(shownPlus().props.accessibilityState).toMatchObject({ expanded: false });
    expect(pages()).toHaveProp("accessibilityElementsHidden", false);
  });

  it("hides the plus while the keyboard is open, so it never covers the field (WCAG 2.4.11)", async () => {
    const keyboard = fakeKeyboard();
    await render(host(false));
    expect(plus()).not.toBeNull();
    await keyboard.emit(true);
    expect(plus()).toBeNull();
    await keyboard.emit(false);
    expect(plus()).not.toBeNull();
  });

  it("closes the menu when the keyboard hides the plus", async () => {
    const keyboard = fakeKeyboard();
    await render(host(false));
    await userEvent.setup().press(shownPlus());
    expect(pages()).toHaveProp("accessibilityElementsHidden", true);
    await keyboard.emit(true);
    expect(pages()).toHaveProp("accessibilityElementsHidden", false);
    await keyboard.emit(false);
    expect(shownPlus().props.accessibilityState).toMatchObject({ expanded: false });
    expect(pages()).toHaveProp("accessibilityElementsHidden", false);
  });
});

/** The room the host gives the page below its content, as the page reads it. */
function Room() {
  return <Text testID="room">{String(useContext(QuickActionsRoomContext))}</Text>;
}

/** What the sidebar was last handed. */
interface Held {
  menu: SidebarMenu | null;
}

/** The host in sidebar mode or not, with a registry that keeps what it was last given. */
function sidebarHost(offline: boolean, sidebar: boolean, held: Held, task = false) {
  const registry: SidebarMenuRegistry = {
    set: (_owner, menu) => {
      held.menu = menu;
    },
    clear: () => {
      held.menu = null;
    },
  };
  return (
    <ThemeProvider scheme="light">
      <ShellContext.Provider value={shellWith(offline)}>
        <SidebarModeContext.Provider value={sidebar}>
          <SidebarMenuContext.Provider value={registry}>
            <QuickActionsHost under={80}>
              <TaskPage held={task} />
            </QuickActionsHost>
          </SidebarMenuContext.Provider>
        </SidebarModeContext.Provider>
      </ShellContext.Provider>
    </ThemeProvider>
  );
}

describe("QuickActionsHost beside the tablet sidebar", () => {
  afterEach(() => jest.restoreAllMocks());

  it("draws no plus and leaves no room for one, and hands its menu to the sidebar", async () => {
    fakeKeyboard();
    const held: Held = { menu: null };
    await render(sidebarHost(false, true, held));
    expect(plus()).toBeNull();
    expect(screen.getByTestId("room")).toHaveTextContent("0");
    // No profile read: the default quick actions, and no page action.
    expect(held.menu).toEqual({
      pageActions: [],
      quickActions: ["addExpense", "addAccount", "checkIn"],
    });
  });

  it("on a phone hands nothing to the sidebar and keeps the plus and its room", async () => {
    fakeKeyboard();
    const held: Held = { menu: null };
    await render(sidebarHost(false, false, held));
    expect(plus()).not.toBeNull();
    // The plus (56) and its gap (12).
    expect(screen.getByTestId("room")).toHaveTextContent("68");
    expect(held.menu).toBeNull();
  });

  it("offers no Add offline, while the keyboard is open or during a task, as the plus would be hidden", async () => {
    const keyboard = fakeKeyboard();
    const held: Held = { menu: null };
    const view = await render(sidebarHost(false, true, held));
    expect(held.menu).not.toBeNull();
    await keyboard.emit(true);
    expect(held.menu).toBeNull();
    await keyboard.emit(false);
    expect(held.menu).not.toBeNull();
    await view.rerender(sidebarHost(true, true, held));
    expect(held.menu).toBeNull();
    await view.rerender(sidebarHost(false, true, held));
    expect(held.menu).not.toBeNull();
    await view.rerender(sidebarHost(false, true, held, true));
    expect(held.menu).toBeNull();
  });
});
