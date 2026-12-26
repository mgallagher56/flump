import { APP_LOCK } from "@flump/copy/appLock";
/**
 * The real devices behind the session (plan section 5.2): expo-crypto for PKCE, expo-secure-store
 * for the refresh token, the system browser sheet from expo-web-browser, and the app's API client.
 * Everything else in `src/auth` is plain code tested on Node.
 */
import { requireOptionalNativeModule } from "expo";
import * as Crypto from "expo-crypto";
import type * as LocalAuthentication from "expo-local-authentication";
import type * as Network from "expo-network";
import * as SecureStore from "expo-secure-store";
import * as WebBrowser from "expo-web-browser";
import { AppState, PixelRatio, Platform, Settings } from "react-native";
import { usesFixtureSignIn } from "../config";
import type { AuthConfig, MobileConfig } from "../config";
import { createAccountCheck } from "../data/account";
import { createAppApiClient } from "../data/apiClient";
import type { ApiClient } from "../data/apiClient";
import { createUpdateCheck } from "../data/clientPolicy";
import type { UpdateCheck } from "../data/clientPolicy";
import { createDeleteAccount, DELETE_TIMEOUT_MS } from "../data/deleteAccount";
import { createDeviceCacheStore, createDeviceOutboxStore } from "../data/deviceCache";
import { createDeviceFiles, createShareSheet, createSweepFiles } from "../data/deviceFiles";
import { createConfirmEmailChange, createStartEmailChange } from "../data/emailChange";
import { createExportData, createYearPack, sweepExports } from "../data/exportData";
import { sweepHttpCache } from "../data/httpCacheSweep";
import { IMPORT_WRITE_TIMEOUT_MS } from "../data/imports";
import { createOfflineCache } from "../data/offlineCache";
import type { OfflineCache } from "../data/offlineCache";
import type { EditsDevice } from "../data/outbox";
import { createPictureDevice } from "../data/pictureDevice";
import { createReceiptDevice } from "../data/receiptDevice";
import type { ReceiptDevice } from "../data/receiptFiles";
import { RECEIPT_UPLOAD_TIMEOUT_MS } from "../data/receiptFiles";
import { createResetFinancialData } from "../data/resetFinancialData";
import { createServerSignOut } from "../data/serverSignOut";
import { createSignInCodes } from "../data/signInCodes";
import type { SignInCodes } from "../data/signInCodes";
import { createWorkosClient } from "../data/workos";
import { createAppInFront } from "../device/appInFront";
import { appVersion } from "../device/appVersion";
import { deviceCheckInReminder } from "../device/checkInReminder";
import type { CheckInReminder } from "../device/checkInReminder";
import type { PictureDevice } from "../device/choosePicture";
import { createConnectivity } from "../device/connectivity";
import type { Connectivity } from "../device/connectivity";
import { createDateReminders } from "../device/dateReminders";
import type { DateReminders } from "../device/dateReminders";
import { createExpoNotificationsAdapter } from "../device/localNotifications";
import type { ExpoNotificationsModule } from "../device/localNotifications";
import { createSignInDevicePass } from "../device/signInDevicePass";
import { deviceSplitLink } from "../device/splitLink";
import type { AccountDataActions } from "../features/account-data/useAccountData";
import {
  createHomeWidgets,
  createTextScaling,
  isFigureWidgetsModule,
  isQuickAddModule,
  redrawAroundUse,
  showFigureView,
} from "../widgets/homeWidgets";
import type { HomeWidgets } from "../widgets/homeWidgets";
import { createWidgetFigures } from "../widgets/widgetFigures";
import type { WidgetFigures, WidgetFiguresDeps } from "../widgets/widgetFigures";
import { createAppPin } from "./appPin";
import { createBiometrics, NO_BIOMETRICS } from "./biometrics";
import { createDeviceHousekeeping } from "./deviceHousekeeping";
import { deviceKeys } from "./deviceKeys";
import { createAppLock } from "./deviceLock";
import type { AppLock } from "./deviceLock";
import { createHideAmounts } from "./hideAmounts";
import type { HideAmounts } from "./hideAmounts";
import { monotonicNow } from "./nativeClock";
import { hasNativeWebView } from "./nativeModules";
import { createNativeScreenCapture } from "./nativeScreenCapture";
import { offlineAwareAccessToken } from "./offlineAccess";
import { wipeAfterReinstall } from "./reinstall";
import { createScreenCaptureGuard } from "./screenCaptureGuard";
import type { ScreenCaptureGuard } from "./screenCaptureGuard";
import { createSession } from "./session";
import type { BrowserResult, Session } from "./session";
import { createTokenStore, OWNER_UNAVAILABLE } from "./tokenStore";

const deviceCrypto = {
  randomBytes: (count: number) => Crypto.getRandomBytes(count),
  async sha256(text: string) {
    // The verifier is base64url, so ASCII: one byte per character.
    const bytes = Uint8Array.from(text, (char) => char.charCodeAt(0));
    return new Uint8Array(await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, bytes));
  },
};

async function openBrowser(url: string, redirectUri: string): Promise<BrowserResult> {
  // iOS: a private session, so no WorkOS cookie is kept. Android: a Custom Tab, which shares
  // Chrome's cookies; `max_age=0` in the address makes WorkOS ask again all the same.
  const result = await WebBrowser.openAuthSessionAsync(url, redirectUri, {
    preferEphemeralSession: true,
  });
  return result.type === "success" ? { type: "success", url: result.url } : { type: "closed" };
}

/**
 * The phone's connection signal (E12 S7 follow-up), when this app binary carries expo-network (a
 * development build from before it does not): required only once it is known to be there.
 */
/** True when `value` is the expo-notifications module (it schedules and cancels). */
function isNotificationsModule(value: unknown): value is ExpoNotificationsModule {
  return (
    typeof value === "object" &&
    value !== null &&
    "scheduleNotificationAsync" in value &&
    typeof value.scheduleNotificationAsync === "function"
  );
}

function deviceConnectivity(): Connectivity | undefined {
  if (!requireOptionalNativeModule("ExpoNetwork")) {
    return undefined;
  }
  const network: typeof Network = require("expo-network");
  return createConnectivity(network, AppState);
}

/**
 * The app lock, with the PIN in the secure store and, when this app binary carries
 * expo-local-authentication, Face ID or a fingerprint: the module is required only once it is known
 * to be there. The end-to-end build has no lock, and a release build cannot be that build.
 */
function createDeviceAppLock(
  screenCapture: ScreenCaptureGuard,
  signIn: AuthConfig,
  accessible: number,
): AppLock | undefined {
  if (usesFixtureSignIn(signIn)) {
    return undefined;
  }
  let biometrics = NO_BIOMETRICS;
  if (requireOptionalNativeModule("ExpoLocalAuthentication") !== null) {
    const native: typeof LocalAuthentication = require("expo-local-authentication");
    biometrics = createBiometrics(native, Platform.OS === "ios" ? "ios" : "android", {
      prompt: APP_LOCK.prompt,
      usePin: APP_LOCK.usePin,
    });
  }
  return createAppLock({
    pin: createAppPin({ store: SecureStore, accessible, crypto: deviceCrypto }),
    biometrics,
    screenCapture,
    now: () => Date.now(),
    monotonicNow,
  });
}

/**
 * This phone's home screen widgets (F4), when the build has them. `EXPO_PUBLIC_HOME_WIDGETS=on` is
 * the switch app.config.ts reads: a widget sits in the phone's own picker, where the rollout flag
 * cannot hide it, so until launch no build registers one (the library itself is still linked). The drawing code is required only
 * once the native module is known to be there, and each platform bundles its own alone.
 */
function createDeviceHomeWidgets(
  figureDeps: Omit<WidgetFiguresDeps, "show">,
): { homeWidgets: HomeWidgets; widgetFigures: WidgetFigures } | undefined {
  if (process.env.EXPO_PUBLIC_HOME_WIDGETS !== "on") {
    return undefined;
  }
  const native = requireOptionalNativeModule<{ reloadAllWidgets: () => void }>("ExpoWidgets");
  if (!native) {
    return undefined;
  }
  const isIos = Platform.OS === "ios";
  const quickAdd: unknown = isIos
    ? require("../widgets/quickAddApple")
    : require("../widgets/quickAddAndroid");
  const figures: unknown = isIos
    ? require("../widgets/figureWidgetsApple")
    : require("../widgets/figureWidgetsAndroid");
  if (!isQuickAddModule(quickAdd) || !isFigureWidgetsModule(figures)) {
    return undefined;
  }
  if (isIos) {
    return {
      homeWidgets: createHomeWidgets(quickAdd.quickAddWidget),
      widgetFigures: createWidgetFigures({
        ...figureDeps,
        show: showFigureView(figures.figureWidgets),
      }),
    };
  }
  const { scaled, redraw } = createTextScaling(() => PixelRatio.getFontScale());
  const { oneFigure, workTimer, savingsGoal, overview } = figures.figureWidgets;
  redrawAroundUse(() => {
    redraw();
    native.reloadAllWidgets();
  }, AppState);
  return {
    homeWidgets: createHomeWidgets(scaled(quickAdd.quickAddWidget)),
    widgetFigures: createWidgetFigures({
      ...figureDeps,
      show: showFigureView({
        oneFigure: scaled(oneFigure),
        workTimer: scaled(workTimer),
        savingsGoal: scaled(savingsGoal),
        overview: scaled(overview),
      }),
    }),
  };
}

type AppSessionParts = {
  session: Session;
  signInCodes: SignInCodes | undefined;
  api: ApiClient;
  importWriteApi: ApiClient;
  checkForUpdate: UpdateCheck;
  accountData: AccountDataActions;
  receipts: ReceiptDevice;
  pictures: PictureDevice;
  appLock: AppLock | undefined;
  hideAmounts: HideAmounts;
  screenCaptureGuard: ScreenCaptureGuard;
  offlineCache: OfflineCache | undefined;
  edits: EditsDevice | undefined;
  connectivity: Connectivity | undefined;
  homeWidgets: HomeWidgets | undefined;
  widgetFigures: WidgetFigures | undefined;
  checkInReminder: CheckInReminder;
  dateReminders: DateReminders;
};

/** The session, once made: the clients are built before it and read it from here. */
interface SessionSlot {
  session?: Session;
}

export function createAppSession(config: { api: MobileConfig; auth: AuthConfig }): AppSessionParts {
  const version = appVersion();
  // Set once the session is made below; the clients built before it read it from here.
  const late: SessionSlot = {};
  const platform = Platform.OS === "ios" ? "ios" : "android";
  // The clients are built before the session they ask; their calls happen only after sign-in starts.
  // Restored offline, a read first tries one quiet reconnect (E12 S7): pull to refresh, a screen
  // opening or the app coming back to the front then brings fresh figures once Flump answers.
  const sessionForApi = {
    getAccessToken: () => (late.session ? offlineAwareAccessToken(late.session)() : null),
    refresh: () => late.session?.refresh() ?? Promise.resolve("ended" as const),
  };
  const api = createAppApiClient({
    apiBaseUrl: config.api.apiBaseUrl,
    session: sessionForApi,
    client: { version, platform },
    newIdempotencyKey: () => Crypto.randomUUID(),
  });
  // Deleting every row can take longer than an ordinary write (web's DELETE_TIMEOUT_MS).
  const deletionApi = createAppApiClient({
    apiBaseUrl: config.api.apiBaseUrl,
    session: sessionForApi,
    client: { version, platform },
    timeoutMs: DELETE_TIMEOUT_MS,
    newIdempotencyKey: () => Crypto.randomUUID(),
  });
  // A receipt of up to 4 MB on a slow connection takes longer than a JSON write (web's 30 s).
  const uploadApi = createAppApiClient({
    apiBaseUrl: config.api.apiBaseUrl,
    session: sessionForApi,
    client: { version, platform },
    timeoutMs: RECEIPT_UPLOAD_TIMEOUT_MS,
    newIdempotencyKey: () => Crypto.randomUUID(),
  });
  // Committing or undoing an import can save thousands of rows (web's 60 second timeout).
  const importWriteApi = createAppApiClient({
    apiBaseUrl: config.api.apiBaseUrl,
    session: sessionForApi,
    client: { version, platform },
    timeoutMs: IMPORT_WRITE_TIMEOUT_MS,
    newIdempotencyKey: () => Crypto.randomUUID(),
  });
  const accessible = SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY;
  const tokens = createTokenStore(SecureStore, accessible);
  const files = createDeviceFiles();
  const screenCaptureGuard = createScreenCaptureGuard(createNativeScreenCapture());
  const appLock = createDeviceAppLock(screenCaptureGuard, config.auth, accessible);
  // Hide amounts (E12 S18): its flag, kept as the refresh token is.
  const hideAmounts = createHideAmounts({
    store: SecureStore,
    accessible,
    screenCapture: screenCaptureGuard,
  });
  // A plain require on first use, not import(): Metro turns import() into expo's async-require
  // helper resolved through apps/mobile/node_modules, which bundles expo twice (check-mobile-bundle).
  const notifications = createExpoNotificationsAdapter(() => {
    const loaded: unknown = require("expo-notifications");
    if (!isNotificationsModule(loaded)) {
      throw new Error("expo-notifications did not load");
    }
    return loaded;
  });
  const checkInReminder = deviceCheckInReminder(SecureStore, accessible, notifications);
  const dateReminders = createDateReminders({
    store: SecureStore,
    accessible,
    notifications,
    isAndroid: platform === "android",
  });
  // The offline cache (E12 S7): sealed with AES-256-GCM, its key beside the refresh token.
  const cacheStore = createDeviceCacheStore(SecureStore, accessible);
  const offlineCache = cacheStore
    ? createOfflineCache({
        store: cacheStore,
        now: () => Date.now(),
        // Sealed for the person whose session is stored; the session exists before any read.
        owner: () => late.session?.cacheOwner() ?? Promise.resolve(null),
      })
    : undefined;
  // The edits waiting to sync (11 December 2026): their own sealed file and key, kept through the
  // quiet reconnect that sends them, cleared with the session.
  const outboxStore = createDeviceOutboxStore(SecureStore, accessible);
  const editsCleared = new Set<() => void>();
  const edits: EditsDevice | undefined = outboxStore
    ? {
        store: outboxStore,
        // A store that cannot be read now (a locked iPhone) throws: the edits wait, never overwritten.
        owner: async () => {
          const owner = (await late.session?.cacheOwner()) ?? null;
          if (owner === OWNER_UNAVAILABLE) {
            throw new Error("The secure store cannot be read now");
          }
          return owner;
        },
        newId: () => Crypto.randomUUID(),
        subscribeCleared(listener) {
          editsCleared.add(listener);
          return () => {
            editsCleared.delete(listener);
          };
        },
      }
    : undefined;
  const widgets = createDeviceHomeWidgets({
    store: SecureStore,
    accessible,
    hideAmounts,
  });
  const housekeeping = createDeviceHousekeeping({
    sweepExports: () => sweepExports(files),
    sweepHttpCache: () => sweepHttpCache(createSweepFiles()),
    clearLock: async () => appLock?.clear(),
    clearHideAmounts: () => hideAmounts.clear(),
    clearCheckInReminder: () => checkInReminder.clear(),
    clearDateReminders: () => dateReminders.clear(),
    sweepSplitLink: () => deviceSplitLink().sweep(),
    // iOS keeps Keychain items after an uninstall; Android removes the app's storage with it.
    reinstallWipe:
      Platform.OS === "ios"
        ? () =>
            wipeAfterReinstall(
              Settings,
              tokens,
              deviceKeys(SecureStore, accessible, deviceSplitLink()),
            )
        : undefined,
  });
  const signInPass = createSignInDevicePass(SecureStore, accessible);
  const session = createSession({
    config: config.auth,
    crypto: deviceCrypto,
    workos: createWorkosClient(config.auth),
    tokens,
    openBrowser,
    checkAccount: createAccountCheck(api),
    endServerSession: createServerSignOut(config.api.apiBaseUrl),
    beforeFirstRestore: housekeeping.onLaunch,
    wipeDevice: housekeeping.wipe,
    clearReminders: housekeeping.clearReminders,
    clearSignInPass: () => signInPass.clear(),
    clearSplitLink: (starting) => {
      const splitLink = deviceSplitLink();
      void (starting ? splitLink.clearSaved() : splitLink.clear());
    },
    signedInNow: async () => {
      await appLock?.signedInNow();
    },
    signInAgainStarted: () => appLock?.signInAgainStarted() ?? (() => {}),
    clearCache: async () => {
      await offlineCache?.wipe();
      // Its figures too: while new terms wait to be accepted, no screen shows any.
      await widgets?.widgetFigures.forget();
    },
    clearEdits: async () => {
      await outboxStore?.wipe();
      for (const listener of editsCleared) {
        listener();
      }
      // Theirs in the same way, and gone at the same moments: a launch with nobody signed in included,
      // which catches a widget left by a wipe cut short or by a restored iPhone backup.
      await widgets?.homeWidgets.clear();
      await widgets?.widgetFigures.clear();
    },
  });
  late.session = session;
  const downloads = {
    apiBaseUrl: config.api.apiBaseUrl,
    session,
    files,
    share: createShareSheet(),
    inFront: createAppInFront({ appState: AppState, session, lock: appLock }),
    clientHeader: `mobile/${version} (${platform})`,
  };
  const accountData: AccountDataActions = {
    exportData: createExportData(downloads),
    yearPack: createYearPack(downloads),
    deleteAccount: createDeleteAccount(deletionApi),
    startEmailChange: createStartEmailChange(deletionApi),
    confirmEmailChange: createConfirmEmailChange(deletionApi),
    resetFinancialData: createResetFinancialData(deletionApi, () => sweepExports(files)),
  };
  const receipts = createReceiptDevice({
    uploadApi,
    apiBaseUrl: config.api.apiBaseUrl,
    session,
    clientHeader: `mobile/${version} (${platform})`,
    files,
    share: createShareSheet(),
  });
  return {
    session,
    // Its human check needs a web view, which a build from before it does not carry.
    signInCodes: hasNativeWebView()
      ? createSignInCodes(config.api.apiBaseUrl, signInPass)
      : undefined,
    api,
    importWriteApi,
    checkForUpdate: createUpdateCheck(api, version),
    accountData,
    receipts,
    pictures: createPictureDevice(files),
    appLock,
    hideAmounts,
    screenCaptureGuard,
    offlineCache,
    edits,
    connectivity: deviceConnectivity(),
    checkInReminder,
    dateReminders,
    homeWidgets: widgets?.homeWidgets,
    widgetFigures: widgets?.widgetFigures,
  };
}
