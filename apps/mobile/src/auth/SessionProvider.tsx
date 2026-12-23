import { createContext, useContext, useEffect, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import { AppState } from "react-native";
import type { ApiClient } from "../data/apiClient";
import type { UpdateCheck } from "../data/clientPolicy";
import type { OfflineCache } from "../data/offlineCache";
import type { EditsDevice } from "../data/outbox";
import type { ReceiptDevice } from "../data/receiptFiles";
import type { SignInCodes } from "../data/signInCodes";
import type { CheckInReminder } from "../device/checkInReminder";
import type { Connectivity } from "../device/connectivity";
import type { DateReminders } from "../device/dateReminders";
import type { AccountDataActions } from "../features/account-data/useAccountData";
import type { HomeWidgets } from "../widgets/homeWidgets";
import type { WidgetFigures } from "../widgets/widgetFigures";
import type { AppLock } from "./deviceLock";
import type { HideAmounts } from "./hideAmounts";
import type { ScreenCaptureGuard } from "./screenCaptureGuard";
import type { Session } from "./session";
import { INITIAL_STATE } from "./sessionMachine";
import type { SessionState } from "./sessionMachine";
import { watchConnection } from "./watchConnection";

export interface AppSession {
  session: Session;
  /** Signing in on Flump's own screen; absent in a build without a web view for its human check. */
  signInCodes?: SignInCodes;
  /** The marketing site, for the legal links on the sign-in screen. */
  marketingOrigin: string;
  /** The web app, for pages the app does not have yet (S4); null links them to the marketing site. */
  webAppOrigin?: string | null;
  /** The `/v1` API origin, used to show the MCP server address on Connect AI (S16). */
  apiBaseUrl?: string;
  /** The app's one API client, whose 401s ask this session to refresh (S3: screens read through it). */
  api?: ApiClient;
  /** The same API with the 60 second timeout that committing and undoing an import wait for. */
  importWriteApi?: ApiClient;
  /** The version gate: true when this build is below the server's minimum (plan section 4.9). */
  checkForUpdate?: UpdateCheck;
  /** "Download your data" and "Delete your account", with this session's token (E12 S9). */
  accountData?: AccountDataActions;
  /** A tax record receipt's phone side: pickers, shrinking, the 30 s upload client and the viewer. */
  receipts?: ReceiptDevice;
  /** The optional app lock on this phone (E12 S9); absent where the build has no lock module. */
  appLock?: AppLock;
  /** Hide amounts on this phone (E12 S18), read by `HideAmountsProvider` inside `app/(app)`. */
  hideAmounts?: HideAmounts;
  /** The shared screen capture guard (E12 S18); counts reasons and manages Android FLAG_SECURE. */
  screenCaptureGuard?: ScreenCaptureGuard;
  /** The sealed offline cache (E12 S7); absent where the platform gives no cache folder. */
  offlineCache?: OfflineCache;
  /** The edits waiting to sync (11 December 2026); absent where the platform gives no folder. */
  edits?: EditsDevice;
  /**
   * The phone's connection signal (E12 S7 follow-up): a drop moves a signed-in session offline at
   * once and a return reconnects at once. Absent where the build has no expo-network module, which
   * leaves the timed reconnects and a failed save as before.
   */
  connectivity?: Connectivity;
  /** Local monthly check-in day reminder on this phone only. */
  checkInReminder?: CheckInReminder;
  /** Reminders before saved dates, on this phone only. */
  dateReminders?: DateReminders;
  /** The home screen widgets (F4); absent in a build without them. */
  homeWidgets?: HomeWidgets;
  /** What those widgets may show of the person's figures, on this phone only. */
  widgetFigures?: WidgetFigures;
}

/** Why there is no session: a bad config value, or native modules this app binary lacks. */
export type StartProblem =
  | { kind: "misconfigured" }
  | { kind: "unavailable"; missing: Array<string> };

const SessionContext = createContext<AppSession | null>(null);
const StartProblemContext = createContext<StartProblem>({ kind: "misconfigured" });

const noSubscription = () => () => {};
const initial = () => INITIAL_STATE;

/**
 * Holds the one session for the app and restores it on launch. `app` is null when the build's
 * config is bad: the first route then says so and nothing signs in.
 */
export function SessionProvider({
  app,
  problem = { kind: "misconfigured" },
  children,
}: {
  app: AppSession | null;
  problem?: StartProblem;
  children: ReactNode;
}) {
  useEffect(() => {
    void app?.session.restore();
  }, [app]);
  useEffect(() => {
    if (!app?.connectivity) {
      return;
    }
    return watchConnection(app.session, app.connectivity);
  }, [app]);
  useEffect(() => {
    const guard = app?.screenCaptureGuard;
    if (!guard) {
      return;
    }
    const subscription = AppState.addEventListener("change", (next) => {
      guard.appStateChanged(next);
    });
    return () => subscription.remove();
  }, [app]);
  return (
    <StartProblemContext.Provider value={problem}>
      <SessionContext.Provider value={app}>{children}</SessionContext.Provider>
    </StartProblemContext.Provider>
  );
}

/** Why sign-in is off when `useSession` gives null. */
export function useStartProblem(): StartProblem {
  return useContext(StartProblemContext);
}

/** The shared screen capture guard for this app session, or undefined in isolated renders. */
export function useScreenCaptureGuard(): ScreenCaptureGuard | undefined {
  return useContext(SessionContext)?.screenCaptureGuard;
}

/** The device check-in day reminder controller, or undefined in isolated renders. */
export function useCheckInReminder(): CheckInReminder | undefined {
  return useContext(SessionContext)?.checkInReminder;
}

/** The date reminders controller, or undefined in isolated renders. */
export function useDateReminders(): DateReminders | undefined {
  return useContext(SessionContext)?.dateReminders;
}

/** The home screen widgets, or undefined in a build without them. */
export function useHomeWidgets(): HomeWidgets | undefined {
  return useContext(SessionContext)?.homeWidgets;
}

/** The figures on those widgets, or undefined in a build without them. */
export function useWidgetFigures(): WidgetFigures | undefined {
  return useContext(SessionContext)?.widgetFigures;
}

/** The session and its state, or null in a misconfigured build. */
export function useSession(): (AppSession & { state: SessionState }) | null {
  const app = useContext(SessionContext);
  const state = useSyncExternalStore(
    app
      ? (listener) => {
          const unsubscribe = app.session.subscribe(listener);
          return () => void unsubscribe();
        }
      : noSubscription,
    app ? app.session.getState : initial,
  );
  return app ? { ...app, state } : null;
}
