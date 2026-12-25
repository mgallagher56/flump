/**
 * Tests only: a session whose state a test sets, with every controller method a mock, wrapped in
 * the providers a signed-in screen reads (E12 S9). Nothing in the app imports it.
 */
import { render } from "@testing-library/react-native";
import type { PropsWithChildren, ReactElement } from "react";
import type { AppLock } from "../auth/deviceLock";
import type { HideAmounts } from "../auth/hideAmounts";
import type { ScreenCaptureGuard } from "../auth/screenCaptureGuard";
import type { ReauthResult, Session } from "../auth/session";
import type { SessionState } from "../auth/sessionMachine";
import { SessionProvider } from "../auth/SessionProvider";
import type { AppSession } from "../auth/SessionProvider";
import type { DeleteOutcome } from "../data/deleteAccount";
import type { ConfirmEmailChangeOutcome, StartEmailChangeOutcome } from "../data/emailChange";
import type { ExportOutcome } from "../data/exportData";
import type { OfflineCache } from "../data/offlineCache";
import type { ResetFinancialDataOutcome } from "../data/resetFinancialData";
import type { SignInCodes } from "../data/signInCodes";
import type { CheckInReminder } from "../device/checkInReminder";
import type { Connectivity } from "../device/connectivity";
import type { DateReminders } from "../device/dateReminders";
import { ThemeProvider } from "../theme/ThemeProvider/ThemeProvider";
import type { HomeWidgets } from "../widgets/homeWidgets";
import type { WidgetFigures } from "../widgets/widgetFigures";

function fakeSession(initial: SessionState = { status: "signedIn" }) {
  let state = initial;
  const listeners = new Set<(s: SessionState) => void>();
  const set = (next: SessionState) => {
    state = next;
    for (const listener of listeners) {
      listener(state);
    }
  };
  const session = {
    getState: () => state,
    subscribe: (listener: (s: SessionState) => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    restore: jest.fn(async () => {}),
    retry: jest.fn(async () => {}),
    reconnect: jest.fn(async () => {}),
    // As the real one: from signedIn only, to the one offline state.
    connectionLost: jest.fn(() => {
      if (state.status === "signedIn") {
        set({ status: "restoredOffline" });
      }
    }),
    isRestoredOffline: () => state.status === "restoredOffline",
    signIn: jest.fn(async () => {}),
    signOut: jest.fn(async () => {}),
    getAccessToken: () => null,
    refresh: jest.fn(),
    reauthenticate: jest.fn(async (): Promise<ReauthResult> => "confirmed"),
    deletionPending: jest.fn(() => set({ status: "deletionPending" })),
    accountDeleted: jest.fn(async () => set({ status: "accountDeleted" })),
    acknowledgeDeletion: jest.fn(() => set({ status: "signedOut", notice: null })),
  };
  return { session: session as unknown as Session & typeof session, set };
}

function fakeAccountData() {
  return {
    exportData: jest.fn(async (): Promise<ExportOutcome> => "shared"),
    yearPack: jest.fn(async (): Promise<ExportOutcome> => "shared"),
    deleteAccount: jest.fn(async (): Promise<DeleteOutcome> => "deleted"),
    resetFinancialData: jest.fn(async (): Promise<ResetFinancialDataOutcome> => ({
      status: "reset",
      profile: { onboardingCompleted: false },
    })),
    startEmailChange: jest.fn(async (): Promise<StartEmailChangeOutcome> => ({ ok: true })),
    confirmEmailChange: jest.fn(async (): Promise<ConfirmEmailChangeOutcome> => ({
      ok: true,
      email: "new@example.com",
    })),
  };
}

export type FakeApp = ReturnType<typeof fakeSession> & {
  accountData: ReturnType<typeof fakeAccountData>;
  app: AppSession;
};

export function fakeApp(
  initial?: SessionState,
  over: {
    /** Flump's own sign-in; left out, the browser is the way in. */
    signInCodes?: SignInCodes;
    appLock?: AppLock;
    hideAmounts?: HideAmounts;
    screenCaptureGuard?: ScreenCaptureGuard;
    accountData?: boolean;
    offlineCache?: OfflineCache;
    connectivity?: Connectivity;
    checkInReminder?: CheckInReminder;
    dateReminders?: DateReminders;
    homeWidgets?: HomeWidgets;
    widgetFigures?: WidgetFigures;
  } = {},
): FakeApp {
  const fake = fakeSession(initial);
  const accountData = fakeAccountData();
  return {
    ...fake,
    accountData,
    app: {
      session: fake.session,
      marketingOrigin: "https://site.test.invalid",
      webAppOrigin: "https://app.test.invalid",
      accountData: over.accountData === false ? undefined : accountData,
      appLock: over.appLock,
      signInCodes: over.signInCodes,
      hideAmounts: over.hideAmounts,
      screenCaptureGuard: over.screenCaptureGuard,
      offlineCache: over.offlineCache,
      connectivity: over.connectivity,
      checkInReminder: over.checkInReminder,
      dateReminders: over.dateReminders,
      homeWidgets: over.homeWidgets,
      widgetFigures: over.widgetFigures,
    },
  };
}

/** Renders a screen inside the theme and the session, which stay round it when it is drawn again. */
export async function renderWithSession(ui: ReactElement, app: FakeApp) {
  return render(ui, {
    wrapper: ({ children }: PropsWithChildren) => (
      <ThemeProvider scheme="light">
        <SessionProvider app={app.app}>{children}</SessionProvider>
      </ThemeProvider>
    ),
  });
}
