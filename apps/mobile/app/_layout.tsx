import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import type * as AuthDeps from "../src/auth/authDeps";
import { missingNativeModules } from "../src/auth/nativeModules";
import { sessionHoldsData } from "../src/auth/sessionMachine";
import { SessionProvider, useSession } from "../src/auth/SessionProvider";
import type { AppSession, StartProblem } from "../src/auth/SessionProvider";
import { loadSignInConfig } from "../src/config";
import { HOME_TITLE } from "../src/copy/brand";
import { setDeviceNoun } from "../src/copy/device";
import { ApiProvider } from "../src/data/ApiProvider";
import { OutboxProvider } from "../src/data/OutboxProvider";
import { createQueryClient } from "../src/data/queryClient";
import { startQuietPlanRead } from "../src/data/retirementPlan";
import { workOutDeviceNoun } from "../src/device/deviceNoun";
import { hideLogBoxInFixtureBuild, isFixtureBuild } from "../src/device/fixtureLogBox";
import { deviceMotionPreferenceStore } from "../src/device/motionPreference";
import { deviceSectionOpenStore } from "../src/device/sectionOpen";
import { deviceThemePreferenceStore } from "../src/device/themePreference";
import { useUpdateRequired } from "../src/features/app-update/useUpdateRequired";
import { usePlusIdentity } from "../src/features/plus/usePlusIdentity";
import { useStackScreenOptions } from "../src/navigation/stackOptions";
import { UpdateRequired } from "../src/screens/UpdateRequired/UpdateRequired";
import { MotionProvider } from "../src/theme/MotionProvider/MotionProvider";
import { SectionOpenProvider } from "../src/theme/SectionOpenProvider/SectionOpenProvider";
import { holdSplashScreen, useSplashHandoff } from "../src/theme/splashHandoff";
import { ThemeProvider, useTheme } from "../src/theme/ThemeProvider/ThemeProvider";

/**
 * Reads the config once. A bad value stops sign-in before any network call (plan section 5.3).
 * The sign-in code loads native modules as it is imported, so it is required only once they are
 * known to be there: a host app without them (Expo Go) then still opens, and says so.
 */
type StartResult = { app: AppSession | null; problem?: StartProblem };

function startApp(): StartResult {
  const missing = missingNativeModules();
  if (missing.length > 0) {
    return { app: null, problem: { kind: "unavailable", missing } };
  }
  try {
    const config = loadSignInConfig();
    const { createAppSession }: typeof AuthDeps = require("../src/auth/authDeps");
    const {
      session,
      api,
      importWriteApi,
      checkForUpdate,
      accountData,
      appLock,
      hideAmounts,
      screenCaptureGuard,
      offlineCache,
      edits,
      connectivity,
      checkInReminder,
    } = createAppSession(config);
    return {
      app: {
        session,
        api,
        importWriteApi,
        checkForUpdate,
        accountData,
        appLock,
        hideAmounts,
        screenCaptureGuard,
        offlineCache,
        edits,
        connectivity,
        checkInReminder,
        marketingOrigin: config.site.marketingOrigin,
        webAppOrigin: config.site.webAppOrigin,
        apiBaseUrl: config.api.apiBaseUrl,
      },
    };
  } catch {
    return { app: null, problem: { kind: "misconfigured" } };
  }
}

const fixtureSource = { EXPO_PUBLIC_WORKOS_API_URL: process.env.EXPO_PUBLIC_WORKOS_API_URL };
// No LogBox toasts in an e2e or device-check build: they catch Maestro's taps (`fixtureLogBox.ts`).
hideLogBoxInFixtureBuild(fixtureSource, { devBuild: __DEV__ });
// No drifting orbs in one either: Maestro waits for a still screen after every step (MotionProvider).
const FORCE_REDUCED_MOTION = isFixtureBuild(fixtureSource, { devBuild: __DEV__ });

// The splash screen stays up until the root view has laid out (`SplashRoot`).
holdSplashScreen();

// The words name the device in the person's hand: "this iPad", "this device" (`copy/device.ts`).
setDeviceNoun(workOutDeviceNoun());

const styles = StyleSheet.create({ root: { flex: 1 } });

/** Every route sits in this view: its first layout hides the splash screen (`splashHandoff.ts`). */
function SplashRoot({ children }: { children: ReactNode }) {
  const onLayout = useSplashHandoff();
  return (
    <View style={styles.root} onLayout={onLayout}>
      {children}
    </View>
  );
}

function ThemedStack() {
  const theme = useTheme();
  const screenOptions = useStackScreenOptions();
  return (
    <>
      <StatusBar style={theme.scheme === "dark" ? "light" : "dark"} />
      <Stack screenOptions={screenOptions}>
        {/* Signed in: the gate, the tabs and their pages, with their own stack (S4). */}
        <Stack.Screen name="(app)" options={{ headerShown: false, title: HOME_TITLE }} />
        {/* Signed out: public calculators outside SessionGate (E12 S17). */}
        <Stack.Screen name="(signed-out)" options={{ headerShown: false }} />
        <Stack.Screen name="auth/callback" options={{ headerShown: false }} />
        {__DEV__ ? (
          <Stack.Screen name="(dev)/engine-check" options={{ title: "Device check" }} />
        ) : null}
        {__DEV__ ? (
          <Stack.Screen name="(dev)/gallery" options={{ title: "Component gallery" }} />
        ) : null}
        {__DEV__ ? (
          <Stack.Screen name="(dev)/sign-in-check" options={{ title: "Sign-in check" }} />
        ) : null}
      </Stack>
    </>
  );
}

/**
 * The version gate (plan section 4.9), above every route: below the server's minimum nothing else
 * shows, signed in or not. The check fails open.
 */
function UpdateGate({ children }: { children: ReactNode }) {
  const app = useSession();
  const { required, recheck } = useUpdateRequired(app?.checkForUpdate);
  return required ? <UpdateRequired onCheckAgain={recheck} /> : children;
}

/**
 * The API client and the query cache, which is dropped whenever nobody is signed in. While someone
 * is signed in and online, each successful read is saved to the sealed offline cache (E12 S7).
 */
function DataLayer({
  queryClient,
  children,
}: {
  queryClient: ReturnType<typeof createQueryClient>;
  children: ReactNode;
}) {
  const app = useSession();
  const signedIn = app ? sessionHoldsData(app.state.status) : false;
  // RevenueCat knows this phone as the signed-in Flump user, so store purchases reach their account.
  const getAccessToken = useCallback(() => app?.session.getAccessToken() ?? null, [app]);
  usePlusIdentity(app?.state.status, getAccessToken);
  useEffect(() => {
    const cache = app?.offlineCache;
    if (!app || !cache) {
      return;
    }
    const canSave = () => app.session.getState().status === "signedIn";
    const stopWatching = cache.watch(queryClient, canSave);
    // The retirement plan, an optional read only its page starts, is read quietly once Home's
    // reads succeed, so the sealed copy has it too (S21 ruling 1).
    const stopQuietRead = startQuietPlanRead(queryClient, () => app.api ?? null, canSave);
    return () => {
      stopWatching();
      stopQuietRead();
    };
  }, [app, queryClient]);
  return (
    <ApiProvider
      client={app?.api ?? null}
      importWriteClient={app?.importWriteApi ?? null}
      queryClient={queryClient}
      signedIn={signedIn}
      receipts={app?.receipts ?? null}
    >
      {/* Edits made offline wait here and are sent once Flump answers (11 December 2026). */}
      <OutboxProvider
        device={app?.edits}
        api={app?.api ?? null}
        queryClient={queryClient}
        offline={app?.state.status !== "signedIn"}
      >
        {children}
      </OutboxProvider>
    </ApiProvider>
  );
}

export default function RootLayout() {
  const [{ app, problem }] = useState(startApp);
  // Any read answering 410 account_deleted shows the last step of the deletion (E12 S9).
  const [queryClient] = useState(() =>
    createQueryClient({ onAccountDeleted: () => app?.session.deletionPending() }),
  );
  // The colour theme choice, read before the first frame and kept through sign-out (E12 S9).
  const [themeStore] = useState(deviceThemePreferenceStore);
  // The lasting Reduce motion choice, kept on this phone the same way (app redesign A9, G6).
  const [motionStore] = useState(deviceMotionPreferenceStore);
  // Which collapsible sections were opened or closed, kept on this phone the same way (owner, 9 Dec).
  const [sectionStore] = useState(deviceSectionOpenStore);
  return (
    <ThemeProvider store={themeStore}>
      <SplashRoot>
        <MotionProvider store={motionStore} forceReduced={FORCE_REDUCED_MOTION}>
          <SectionOpenProvider store={sectionStore}>
            {/* A null app makes the first route say why sign-in is off; dev screens still open. */}
            <SessionProvider app={app} problem={problem}>
              <DataLayer queryClient={queryClient}>
                <UpdateGate>
                  <ThemedStack />
                </UpdateGate>
              </DataLayer>
            </SessionProvider>
          </SectionOpenProvider>
        </MotionProvider>
      </SplashRoot>
    </ThemeProvider>
  );
}
