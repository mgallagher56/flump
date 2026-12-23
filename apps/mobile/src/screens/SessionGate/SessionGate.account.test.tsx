import {
  ACCOUNT_DELETED_CLOSE,
  LOCKED,
  WEB_ACCOUNT_DELETED,
  WEB_DELETE,
  WEB_EXPORT,
  WEB_FINISH_DELETION,
} from "@flump/copy/accountData";
/**
 * The session gate's S9 screens: the deletion states, the in-place delete on the Not invited and
 * Terms screens, and the app lock's cover over the shell.
 */
import { act, fireEvent, render, screen, within } from "@testing-library/react-native";
import { useEffect } from "react";
import { Alert, AppState, Platform } from "react-native";
import type { AppStateStatus } from "react-native";
import { createAppLock, LOCK_AFTER_MS } from "../../auth/deviceLock";
import type { AppLock } from "../../auth/deviceLock";
import { SessionProvider } from "../../auth/SessionProvider";
import { SheetModal } from "../../components/SheetModal/SheetModal";
import { Text } from "../../components/Text/Text";
import { SIGN_OUT } from "../../copy/auth";
import { DEVICE_LOCK_KEY } from "../../device/storageKeys";
import { fakeApp } from "../../testing/fakeAppSession";
import type { FakeApp } from "../../testing/fakeAppSession";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { SessionGate } from "./SessionGate";

const FIGURE = "£52,100";

/** How many times the shell has mounted: a remount would lose the route and any page's state. */
let shellMounts = 0;
function ShellProbe() {
  useEffect(() => {
    shellMounts += 1;
  }, []);
  return <Text testID="shell">{FIGURE}</Text>;
}

async function gate(app: FakeApp) {
  shellMounts = 0;
  await render(
    <ThemeProvider scheme="light">
      <SessionProvider app={app.app}>
        <SessionGate>
          <ShellProbe />
        </SessionGate>
      </SessionProvider>
    </ThemeProvider>,
  );
}

/** Presses the confirm button of the platform alert the last Alert.alert call opened. */
async function confirmAlert(
  alert: jest.SpyInstance<void, Parameters<typeof Alert.alert>>,
  label: string,
) {
  const buttons = alert.mock.calls.at(-1)?.[2] ?? [];
  await act(async () => {
    await buttons.find((b) => b.text === label)?.onPress?.();
  });
}

describe("the deletion states", () => {
  it("deletionPending replaces the shell with the last step, and Sign out asks first", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    const app = fakeApp({ status: "deletionPending" });
    await gate(app);
    expect(screen.queryByTestId("shell")).toBeNull();
    expect(screen.getByRole("header")).toHaveTextContent(WEB_FINISH_DELETION.heading);
    await fireEvent.press(screen.getByRole("button", { name: SIGN_OUT }));
    expect(app.session.signOut).not.toHaveBeenCalled();
    await confirmAlert(alert, SIGN_OUT);
    expect(app.session.signOut).toHaveBeenCalledTimes(1);
    alert.mockRestore();
  });

  it("accountDeleted replaces the shell with the confirmation; Close goes to sign-in", async () => {
    const app = fakeApp({ status: "accountDeleted" });
    await gate(app);
    expect(screen.queryByTestId("shell")).toBeNull();
    expect(screen.getByRole("header")).toHaveTextContent(WEB_ACCOUNT_DELETED.heading);
    await fireEvent.press(screen.getByRole("button", { name: ACCOUNT_DELETED_CLOSE }));
    expect(app.session.acknowledgeDeletion).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Sign in" })).toBeOnTheScreen();
  });
});

describe.each([["termsRequired", "Please check our terms and privacy notice"]] as const)(
  "data rights on the %s screen",
  (status, heading) => {
    it("offers download and delete; delete opens in place and Cancel comes back", async () => {
      const app = fakeApp({ status });
      await gate(app);
      expect(screen.getByRole("header", { name: heading })).toBeOnTheScreen();
      await fireEvent.press(screen.getByRole("button", { name: WEB_EXPORT.heading }));
      await fireEvent.press(screen.getByTestId("export-data-button"));
      expect(app.accountData.exportData).toHaveBeenCalledTimes(1);
      await fireEvent.press(screen.getByTestId("download-data-close"));

      await fireEvent.press(screen.getByRole("button", { name: WEB_DELETE.heading }));
      expect(screen.getByRole("header", { name: WEB_DELETE.confirmTitle })).toBeOnTheScreen();
      await fireEvent.press(screen.getByRole("button", { name: "Cancel" }));
      expect(screen.getByRole("header", { name: heading })).toBeOnTheScreen();
    });

    it("a deletion from there wipes and confirms", async () => {
      const app = fakeApp({ status });
      await gate(app);
      await fireEvent.press(screen.getByRole("button", { name: WEB_DELETE.heading }));
      await fireEvent.changeText(screen.getByLabelText("Type DELETE to confirm"), "DELETE");
      await fireEvent.press(screen.getByRole("button", { name: WEB_DELETE.confirm }));
      expect(app.session.accountDeleted).toHaveBeenCalledTimes(1);
      expect(screen.getByRole("header")).toHaveTextContent(WEB_ACCOUNT_DELETED.heading);
    });
  },
);

const cover = () => screen.queryByTestId("app-switcher-cover");
/**
 * The shell, there for a screen reader: the default query, which skips hidden elements. Used
 * whenever no cover shows, so a shell left hidden after the cover goes fails.
 */
const shell = () => screen.getByTestId("shell");
/**
 * The shell, mounted: hidden elements included, because while the cover shows its
 * `accessibilityViewIsModal` hides the shell from screen readers (and so from default queries).
 * Only while the cover is on.
 */
const mountedShell = () => screen.getByTestId("shell", { includeHiddenElements: true });
/**
 * The cover drawn inside an open sheet, a window of its own above the shell. On a phone the sheet's
 * window is not a sibling of the shell's cover; in the test tree it is, so hidden elements count.
 */
const inSheet = () =>
  within(screen.getByTestId("probe-sheet", { includeHiddenElements: true })).queryByTestId(
    "app-switcher-cover",
    { includeHiddenElements: true },
  );

/**
 * Not rendered at all, not merely hidden: a native stack's screens sit outside the accessibility
 * flags of a parent view, so a screen reader read figures through a hidden shell (device check).
 */
const shellHidden = () =>
  screen.queryByTestId("shell", { includeHiddenElements: true }) === null &&
  screen.queryByText(/£/, { includeHiddenElements: true }) === null;

function lockWith(over: {
  flag?: string;
  level?: number;
  succeed?: boolean;
  exempt?: boolean;
  /** The flag's read never settles, so the lock stays `checking`. */
  pending?: boolean;
}) {
  const values = new Map<string, string>(over.flag ? [[DEVICE_LOCK_KEY, over.flag]] : []);
  const auth = {
    getEnrolledLevelAsync: jest.fn(async () => over.level ?? 3),
    authenticateAsync: jest.fn(async () => ({ success: over.succeed ?? true })),
  };
  const lock: AppLock = createAppLock({
    auth,
    store: {
      getItemAsync: (key: string) =>
        over.pending
          ? new Promise<string | null>(() => {})
          : Promise.resolve(values.get(key) ?? null),
      setItemAsync: async (key: string, value: string) => void values.set(key, value),
      deleteItemAsync: async (key: string) => void values.delete(key),
    },
    accessible: 0,
    now: () => 0,
    isExempt: () => over.exempt ?? false,
    prompts: { unlock: "u", turnOn: "on", turnOff: "off" },
  });
  return { lock, auth, values };
}

describe("the app lock over the shell", () => {
  let appStateListeners: Array<(next: AppStateStatus) => void> = [];
  beforeEach(() => {
    appStateListeners = [];
    jest.spyOn(AppState, "addEventListener").mockImplementation((_type, handler) => {
      appStateListeners.push(handler);
      return { remove: () => undefined };
    });
  });
  afterEach(() => jest.restoreAllMocks());

  it.each([
    ["checking", { flag: "on", pending: true }, null],
    ["locked", { flag: "on" }, LOCKED.heading],
    ["noScreenLock", { flag: "on", level: 0 }, LOCKED.heading],
  ] as const)("while %s, no part of the shell is rendered", async (phase, over, heading) => {
    const { lock } = lockWith(over);
    await gate(fakeApp({ status: "signedIn" }, { appLock: lock }));
    expect(lock.getPhase()).toBe(phase);
    if (heading) {
      expect(screen.getByRole("header")).toHaveTextContent(heading);
    } else {
      expect(screen.getByTestId("locked")).toBeOnTheScreen();
    }
    expect(shellHidden()).toBe(true);
  });

  it("with the lock off, the shell shows and nothing covers it", async () => {
    const { lock } = lockWith({});
    await gate(fakeApp({ status: "signedIn" }, { appLock: lock }));
    expect(shell()).toHaveTextContent(FIGURE);
    expect(screen.queryByText(LOCKED.heading)).toBeNull();
  });

  it("a cold start with the lock on covers the shell; Unlock uncovers it", async () => {
    const { lock } = lockWith({ flag: "on" });
    await gate(fakeApp({ status: "signedIn" }, { appLock: lock }));
    expect(screen.getByRole("header")).toHaveTextContent(LOCKED.heading);
    // The shell is not rendered behind the cover; the route lives in expo-router's global state.
    expect(shellHidden()).toBe(true);
    await fireEvent.press(screen.getByRole("button", { name: LOCKED.unlock }));
    expect(shell()).toBeOnTheScreen();
    expect(screen.queryByText(LOCKED.heading)).toBeNull();
  });

  it("a failed unlock stays locked", async () => {
    const { lock } = lockWith({ flag: "on", succeed: false });
    await gate(fakeApp({ status: "signedIn" }, { appLock: lock }));
    await fireEvent.press(screen.getByRole("button", { name: LOCKED.unlock }));
    expect(screen.getByText(LOCKED.heading)).toBeOnTheScreen();
    expect(shellHidden()).toBe(true);
  });

  it("Sign out from the lock screen asks first, then signs out", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    const { lock } = lockWith({ flag: "on", level: 0 });
    const app = fakeApp({ status: "signedIn" }, { appLock: lock });
    await gate(app);
    expect(screen.getByText(LOCKED.noScreenLock)).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: LOCKED.unlock })).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: SIGN_OUT }));
    await confirmAlert(alert, SIGN_OUT);
    expect(app.session.signOut).toHaveBeenCalledTimes(1);
  });

  it("while unlocked on iOS, a system sheet or the app switcher puts a cover over the shell, which stays mounted", async () => {
    const { lock } = lockWith({ flag: "on" });
    await gate(fakeApp({ status: "signedIn" }, { appLock: lock }));
    await fireEvent.press(screen.getByRole("button", { name: LOCKED.unlock }));
    expect(shell()).toBeOnTheScreen();
    expect(cover()).toBeNull();
    for (const state of ["inactive", "background"] as const) {
      await act(async () => {
        for (const listener of appStateListeners) {
          listener(state);
        }
      });
      expect(cover()).toBeOnTheScreen();
      expect(mountedShell()).toBeOnTheScreen();
      // VoiceOver reads only the cover: the mounted shell's figures are hidden from it.
      expect(cover()).toHaveProp("accessibilityViewIsModal", true);
      expect(screen.queryByText(FIGURE)).toBeNull();
      expect(screen.getByText(FIGURE, { includeHiddenElements: true })).toBeTruthy();
      await act(async () => {
        for (const listener of appStateListeners) {
          listener("active");
        }
      });
      expect(cover()).toBeNull();
      expect(shell()).toHaveTextContent(FIGURE);
    }
    // Mounted once at Unlock and never again: the page and its state are where they were.
    expect(shellMounts).toBe(1);
  });

  it("on iOS, an open sheet (a Modal, its own window above the shell) gets the cover inside it", async () => {
    const { lock } = lockWith({});
    shellMounts = 0;
    await render(
      <ThemeProvider scheme="light">
        <SessionProvider app={fakeApp({ status: "signedIn" }, { appLock: lock }).app}>
          <SessionGate>
            <ShellProbe />
            <SheetModal visible presentationStyle="pageSheet" testID="probe-sheet">
              <Text>{FIGURE}</Text>
            </SheetModal>
          </SessionGate>
        </SessionProvider>
      </ThemeProvider>,
    );
    expect(inSheet()).toBeNull();
    await act(async () => {
      for (const listener of appStateListeners) {
        listener("inactive");
      }
    });
    expect(inSheet()).toBeOnTheScreen();
    // No figure is left for a screen reader past the cover (the sheet's own: SheetModal.test.tsx).
    expect(screen.queryByText(FIGURE)).toBeNull();
    await act(async () => {
      for (const listener of appStateListeners) {
        listener("active");
      }
    });
    expect(inSheet()).toBeNull();
  });

  it("while unlocked on Android, no cover: FLAG_SECURE blanks the recents card instead", async () => {
    jest.replaceProperty(Platform, "OS", "android");
    const { lock } = lockWith({ flag: "on" });
    await gate(fakeApp({ status: "signedIn" }, { appLock: lock }));
    await act(async () => lock.unlock());
    await act(async () => {
      for (const listener of appStateListeners) {
        listener("background");
      }
    });
    expect(cover()).toBeNull();
    expect(shell()).toBeOnTheScreen();
    expect(shellMounts).toBe(1);
  });

  it("the phone's own prompt (turning app lock off) brings no cover and no remount", async () => {
    const { lock, auth } = lockWith({ flag: "on" });
    await gate(fakeApp({ status: "signedIn" }, { appLock: lock }));
    await fireEvent.press(screen.getByRole("button", { name: LOCKED.unlock }));
    let answer: (result: { success: boolean }) => void = () => undefined;
    auth.authenticateAsync.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
    );
    let turnedOff: Promise<unknown> = Promise.resolve();
    await act(async () => {
      turnedOff = lock.turnOff();
    });
    await act(async () => {
      for (const listener of appStateListeners) {
        listener("inactive");
      }
    });
    expect(cover()).toBeNull();
    await act(async () => {
      for (const listener of appStateListeners) {
        listener("active");
      }
      answer({ success: true });
      await turnedOff;
    });
    expect(lock.getPhase()).toBe("off");
    expect(shell()).toBeOnTheScreen();
    expect(shellMounts).toBe(1);
  });

  it("the sign-in browser keeps the shell mounted", async () => {
    const { lock } = lockWith({ flag: "on", exempt: true });
    await gate(fakeApp({ status: "signedIn" }, { appLock: lock }));
    await fireEvent.press(screen.getByRole("button", { name: LOCKED.unlock }));
    await act(async () => {
      for (const listener of appStateListeners) {
        listener("background");
      }
    });
    expect(cover()).toBeOnTheScreen();
    expect(mountedShell()).toBeOnTheScreen();
    expect(shellMounts).toBe(1);
  });

  it("the lock never covers the sign-in screen", async () => {
    const { lock } = lockWith({ flag: "on" });
    await gate(fakeApp({ status: "signedOut", notice: null }, { appLock: lock }));
    expect(screen.queryByText(LOCKED.heading)).toBeNull();
    expect(screen.getByRole("button", { name: "Sign in" })).toBeOnTheScreen();
  });
});

const noopAuthResult = (_result: { success: boolean }) => undefined;

describe("S18 iOS switcher cover and browser exemption", () => {
  let appStateListeners: Array<(next: AppStateStatus) => void> = [];
  beforeEach(() => {
    appStateListeners = [];
    jest.spyOn(AppState, "addEventListener").mockImplementation((_type, handler) => {
      appStateListeners.push(handler);
      return { remove: () => undefined };
    });
  });
  afterEach(() => jest.restoreAllMocks());

  const emitAppState = async (next: AppStateStatus) => {
    await act(async () => {
      for (const listener of appStateListeners) {
        listener(next);
      }
    });
  };

  it("on iOS with app lock off, background and inactive cover the shell without unmounting it", async () => {
    const { lock } = lockWith({});
    await gate(fakeApp({ status: "signedIn" }, { appLock: lock }));
    expect(lock.getPhase()).toBe("off");
    expect(shell()).toBeOnTheScreen();
    expect(cover()).toBeNull();

    for (const state of ["inactive", "background"] as const) {
      await emitAppState(state);
      expect(cover()).toBeOnTheScreen();
      expect(mountedShell()).toBeOnTheScreen();
      // VoiceOver reads only the cover: the mounted shell's figures are hidden from it.
      expect(cover()).toHaveProp("accessibilityViewIsModal", true);
      expect(screen.queryByText(FIGURE)).toBeNull();
      expect(screen.getByText(FIGURE, { includeHiddenElements: true })).toBeTruthy();
      await emitAppState("active");
      expect(cover()).toBeNull();
      expect(shell()).toHaveTextContent(FIGURE);
    }
    expect(shellMounts).toBe(1);
  });

  it("on iOS with no appLock instance, background covers the shell without unmounting it", async () => {
    await gate(fakeApp({ status: "signedIn" }));
    expect(cover()).toBeNull();
    expect(shell()).toBeOnTheScreen();

    await emitAppState("background");
    expect(cover()).toBeOnTheScreen();
    expect(mountedShell()).toBeOnTheScreen();

    await emitAppState("active");
    expect(cover()).toBeNull();
    expect(shell()).toBeOnTheScreen();
    expect(shellMounts).toBe(1);
  });

  it("on iOS while the sign-in or re-auth browser is open, the cover still shows while the lock timer stays exempt", async () => {
    let clock = 1_000_000;
    const browserOpen = true;
    const values = new Map<string, string>([[DEVICE_LOCK_KEY, "on"]]);
    const lock = createAppLock({
      auth: {
        getEnrolledLevelAsync: async () => 3,
        authenticateAsync: async () => ({ success: true }),
      },
      store: {
        getItemAsync: async (key: string) => values.get(key) ?? null,
        setItemAsync: async (key: string, value: string) => void values.set(key, value),
        deleteItemAsync: async (key: string) => void values.delete(key),
      },
      accessible: 0,
      now: () => clock,
      isExempt: () => browserOpen,
      prompts: { unlock: "u", turnOn: "on", turnOff: "off" },
    });

    await gate(fakeApp({ status: "signedIn" }, { appLock: lock }));
    await fireEvent.press(screen.getByRole("button", { name: LOCKED.unlock }));
    expect(lock.getPhase()).toBe("unlocked");

    await emitAppState("background");
    expect(cover()).toBeOnTheScreen();
    expect(mountedShell()).toBeOnTheScreen();

    clock += LOCK_AFTER_MS * 2;
    await emitAppState("active");
    expect(cover()).toBeNull();
    expect(shell()).toBeOnTheScreen();
    expect(lock.getPhase()).toBe("unlocked");
  });

  it("on iOS while the sign-in browser is open with app lock off, the cover still shows", async () => {
    const { lock } = lockWith({ exempt: true });
    await gate(fakeApp({ status: "signedIn" }, { appLock: lock }));
    expect(lock.getPhase()).toBe("off");

    await emitAppState("background");
    expect(cover()).toBeOnTheScreen();
    expect(mountedShell()).toBeOnTheScreen();

    await emitAppState("active");
    expect(cover()).toBeNull();
    expect(shell()).toBeOnTheScreen();
  });

  it("on iOS while the phone's own prompt is showing (turning on from off, or turning off from unlocked), no cover shows", async () => {
    const offCase = lockWith({});
    await gate(fakeApp({ status: "signedIn" }, { appLock: offCase.lock }));
    expect(offCase.lock.getPhase()).toBe("off");
    let resolveTurnOn: (result: { success: boolean }) => void = noopAuthResult;
    offCase.auth.authenticateAsync.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveTurnOn = resolve;
        }),
    );
    let turningOn: Promise<unknown> = Promise.resolve();
    await act(async () => {
      turningOn = offCase.lock.turnOn();
    });
    await emitAppState("inactive");
    expect(cover()).toBeNull();
    await act(async () => {
      await emitAppState("active");
      resolveTurnOn({ success: true });
      await turningOn;
    });

    let resolveTurnOff: (result: { success: boolean }) => void = noopAuthResult;
    offCase.auth.authenticateAsync.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveTurnOff = resolve;
        }),
    );
    let turningOff: Promise<unknown> = Promise.resolve();
    await act(async () => {
      turningOff = offCase.lock.turnOff();
    });
    await emitAppState("inactive");
    expect(cover()).toBeNull();
    await act(async () => {
      await emitAppState("active");
      resolveTurnOff({ success: true });
      await turningOff;
    });
    expect(shellMounts).toBe(1);
  });

  it("on Android, never shows the cover when phase is off or unlocked", async () => {
    jest.replaceProperty(Platform, "OS", "android");
    const { lock } = lockWith({});
    await gate(fakeApp({ status: "signedIn" }, { appLock: lock }));
    expect(lock.getPhase()).toBe("off");

    for (const state of ["inactive", "background"] as const) {
      await emitAppState(state);
      expect(cover()).toBeNull();
    }
    await emitAppState("active");
    await act(async () => lock.turnOn());
    expect(lock.getPhase()).toBe("unlocked");
    for (const state of ["inactive", "background"] as const) {
      await emitAppState(state);
      expect(cover()).toBeNull();
    }
  });
});
