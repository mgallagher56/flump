import {
  ACCOUNT_DELETED_CLOSE,
  WEB_ACCOUNT_DELETED,
  WEB_DELETE,
  WEB_EXPORT,
  WEB_FINISH_DELETION,
} from "@flump/copy/accountData";
import { APP_LOCK, APP_PIN, BIOMETRICS_OFFER, LOCKED } from "@flump/copy/appLock";
/**
 * The session gate's S9 screens: the deletion states, the in-place delete on the Not invited and
 * Terms screens, and the app lock's cover over the shell.
 */
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { useEffect } from "react";
import { Alert, AppState, Platform } from "react-native";
import type { AppStateStatus } from "react-native";
import { LOCK_AFTER_MS } from "../../auth/deviceLock";
import { SessionProvider } from "../../auth/SessionProvider";
import { SheetModal } from "../../components/SheetModal/SheetModal";
import { Text } from "../../components/Text/Text";
import { SIGN_OUT } from "../../copy/auth";
import { fakeAppLock, TEST_PIN } from "../../testing/fakeAppLock";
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
  // The lock asks the phone, then puts up its prompt by itself: one step for each, as effects run
  // between them.
  for (let step = 0; step < 3; step += 1) {
    await act(async () => {
      for (let turn = 0; turn < 10; turn += 1) {
        await Promise.resolve();
      }
    });
  }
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
  pin?: null;
  succeed?: boolean;
  /** The person confirms the prompt that comes by itself. */
  confirmsAtOnce?: boolean;
  /** The phone never answers, so the lock stays `checking`. */
  pending?: boolean;
}) {
  const { lock, biometrics } = fakeAppLock({ pin: over.pin });
  biometrics.confirm.mockResolvedValue(over.succeed ?? true);
  if (over.pending) {
    biometrics.kind.mockReturnValue(new Promise(() => {}));
  }
  // The prompt that comes by itself is cancelled, unless a test says otherwise.
  if (!over.confirmsAtOnce) {
    biometrics.confirm.mockResolvedValueOnce(false);
  }
  return { lock, biometrics };
}

const FACE_ID = APP_LOCK.openWithBiometrics("faceId");

describe("the app lock over the shell", () => {
  let appStateListeners: Array<(next: AppStateStatus) => void> = [];
  beforeEach(() => {
    appStateListeners = [];
    // React Native's own Jest stand-in is a function, which is no state at all.
    Object.assign(AppState, { currentState: "active" });
    jest.spyOn(AppState, "addEventListener").mockImplementation((_type, handler) => {
      appStateListeners.push(handler);
      return { remove: () => undefined };
    });
  });
  afterEach(() => jest.restoreAllMocks());

  it.each([
    ["checking", { pending: true }, null],
    ["locked", {}, LOCKED.heading],
    ["signInNeeded", { pin: null }, LOCKED.noPinHeading],
  ] as const)("while %s, no part of the shell is rendered", async (phase, over, heading) => {
    const { lock } = lockWith(over);
    await gate(fakeApp({ status: "signedIn" }, { appLock: lock }));
    expect(lock.getPhase()).toBe(phase);
    if (heading) {
      expect(screen.getByRole("header")).toHaveTextContent(heading);
    } else {
      expect(screen.getByTestId("lock-cover")).toBeOnTheScreen();
    }
    expect(shellHidden()).toBe(true);
  });

  it("the phone asks by itself, once: confirming opens the shell with nothing to press", async () => {
    const { lock, biometrics } = lockWith({ confirmsAtOnce: true });
    await gate(fakeApp({ status: "signedIn" }, { appLock: lock }));
    expect(shell()).toHaveTextContent(FIGURE);
    expect(screen.queryByText(LOCKED.heading)).toBeNull();
    expect(biometrics.confirm).toHaveBeenCalledTimes(1);
  });

  it("a cancelled prompt does not ask again by itself, even when the app comes back", async () => {
    const { lock, biometrics } = lockWith({ succeed: false });
    await gate(fakeApp({ status: "signedIn" }, { appLock: lock }));
    for (const next of ["inactive", "active"] as const) {
      await act(async () => {
        for (const listener of appStateListeners) {
          listener(next);
        }
      });
    }
    expect(biometrics.confirm).toHaveBeenCalledTimes(1);
    expect(shellHidden()).toBe(true);
  });

  it("the PIN opens it too", async () => {
    const { lock } = lockWith({ succeed: false });
    await gate(fakeApp({ status: "signedIn" }, { appLock: lock }));
    await act(async () => {
      await fireEvent.changeText(screen.getByTestId("locked-pin"), TEST_PIN);
    });
    await waitFor(() => expect(shell()).toHaveTextContent(FIGURE));
  });

  it("someone just signed in chooses a PIN, is offered Face ID, and only then sees the shell", async () => {
    const { lock } = lockWith({ pin: null, confirmsAtOnce: true });
    await lock.signedInNow();
    await gate(fakeApp({ status: "signedIn" }, { appLock: lock }));
    expect(screen.getByRole("header")).toHaveTextContent(APP_PIN.heading);
    expect(shellHidden()).toBe(true);
    for (const field of [APP_PIN.new, APP_PIN.again]) {
      expect(await screen.findByText(field)).toBeOnTheScreen();
      await act(async () => {
        await fireEvent.changeText(screen.getByTestId("new-pin"), TEST_PIN);
      });
    }
    expect(await screen.findByText(BIOMETRICS_OFFER.heading("faceId"))).toBeOnTheScreen();
    expect(shellHidden()).toBe(true);
    await fireEvent.press(screen.getByRole("button", { name: FACE_ID }));
    await waitFor(() => expect(shell()).toHaveTextContent(FIGURE));
  });

  it("a forgotten PIN: signing in again as the same person goes on to a new one", async () => {
    const { lock } = lockWith({ succeed: false });
    const app = fakeApp({ status: "signedIn" }, { appLock: lock });
    await gate(app);
    app.session.reauthenticate.mockResolvedValueOnce("differentAccount");
    await fireEvent.press(screen.getByRole("button", { name: LOCKED.forgotten }));
    await waitFor(() => expect(app.session.reauthenticate).toHaveBeenCalledTimes(1));
    expect(lock.getPhase()).toBe("locked");
    expect(await screen.findByRole("alert")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: LOCKED.forgotten }));
    expect(await screen.findByText(APP_PIN.heading)).toBeOnTheScreen();
    expect(shellHidden()).toBe(true);
  });

  it("a cold start covers the shell; Use Face ID uncovers it", async () => {
    const { lock } = lockWith({});
    await gate(fakeApp({ status: "signedIn" }, { appLock: lock }));
    expect(screen.getByRole("header")).toHaveTextContent(LOCKED.heading);
    // The shell is not rendered behind the cover; the route lives in expo-router's global state.
    expect(shellHidden()).toBe(true);
    await fireEvent.press(screen.getByRole("button", { name: FACE_ID }));
    expect(shell()).toBeOnTheScreen();
    expect(screen.queryByText(LOCKED.heading)).toBeNull();
  });

  it("a failed unlock stays locked", async () => {
    const { lock } = lockWith({ succeed: false });
    await gate(fakeApp({ status: "signedIn" }, { appLock: lock }));
    await fireEvent.press(screen.getByRole("button", { name: FACE_ID }));
    expect(screen.getByText(LOCKED.heading)).toBeOnTheScreen();
    expect(shellHidden()).toBe(true);
  });

  it("Sign out from the lock screen asks first, then signs out", async () => {
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
    const { lock } = lockWith({ pin: null });
    const app = fakeApp({ status: "signedIn" }, { appLock: lock });
    await gate(app);
    expect(screen.getByText(LOCKED.noPin)).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: FACE_ID })).toBeNull();
    expect(screen.getByRole("button", { name: LOCKED.signInAgain })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: SIGN_OUT }));
    await confirmAlert(alert, SIGN_OUT);
    expect(app.session.signOut).toHaveBeenCalledTimes(1);
  });

  it("while unlocked on iOS, a system sheet or the app switcher puts a cover over the shell, which stays mounted", async () => {
    const { lock } = lockWith({});
    await gate(fakeApp({ status: "signedIn" }, { appLock: lock }));
    await fireEvent.press(screen.getByRole("button", { name: FACE_ID }));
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
    const { lock } = lockWith({ confirmsAtOnce: true });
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
    const { lock } = lockWith({});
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

  it("the sign-in browser keeps the shell mounted", async () => {
    const { lock } = lockWith({});
    await gate(fakeApp({ status: "signedIn" }, { appLock: lock }));
    await fireEvent.press(screen.getByRole("button", { name: FACE_ID }));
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
    const { lock } = lockWith({});
    await gate(fakeApp({ status: "signedOut", notice: null }, { appLock: lock }));
    expect(screen.queryByText(LOCKED.heading)).toBeNull();
    expect(screen.getByRole("button", { name: "Sign in" })).toBeOnTheScreen();
  });
});

describe("S18 iOS switcher cover and the sign-in browser", () => {
  let appStateListeners: Array<(next: AppStateStatus) => void> = [];
  beforeEach(() => {
    appStateListeners = [];
    // React Native's own Jest stand-in is a function, which is no state at all.
    Object.assign(AppState, { currentState: "active" });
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

  it("on iOS while the sign-in or re-auth browser is open, the cover still shows, and a sign-in that went through leaves it open", async () => {
    let clock = 1_000_000;
    const { lock, biometrics } = fakeAppLock({ now: () => clock });
    biometrics.confirm.mockResolvedValueOnce(false);

    await gate(fakeApp({ status: "signedIn" }, { appLock: lock }));
    await fireEvent.press(screen.getByRole("button", { name: FACE_ID }));
    expect(lock.getPhase()).toBe("unlocked");

    const ended = lock.signInAgainStarted();
    await emitAppState("background");
    expect(cover()).toBeOnTheScreen();
    expect(mountedShell()).toBeOnTheScreen();

    clock += LOCK_AFTER_MS * 2;
    await emitAppState("active");
    await act(async () => ended(true));
    expect(cover()).toBeNull();
    expect(shell()).toBeOnTheScreen();
    expect(lock.getPhase()).toBe("unlocked");
  });
});
