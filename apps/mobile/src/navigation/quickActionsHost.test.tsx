import { act, render, screen, userEvent } from "@testing-library/react-native";
import { Keyboard } from "react-native";
import type { KeyboardEvent } from "react-native";
import { Text } from "../components/Text/Text";
import { ThemeProvider } from "../theme/ThemeProvider/ThemeProvider";
import { QuickActionsHost } from "./quickActionsHost";
import { ShellContext } from "./shell";
import type { Shell } from "./shell";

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

describe("QuickActionsHost", () => {
  afterEach(() => jest.restoreAllMocks());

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
