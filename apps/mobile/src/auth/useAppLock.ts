/**
 * The app lock as the session gate reads it (E12 S9, updated in S18 ruling 6 and owner question 3):
 * its phase, whether the signed-in shell must be taken away (`locked`: locked, or still checking on
 * a cold start), and whether an opaque cover goes over the still-mounted shell (`switcherCover`).
 * It starts the lock once someone is signed in, and asks the phone as soon as the app locks, as a
 * bank's app does; after a cancelled prompt it waits for Unlock.
 *
 * The cover is iOS only: whenever the signed-in shell is mounted and the app is `background` or
 * `inactive`, so the switcher's snapshot shows no figures, the sign-in and re-auth browser included.
 * Android never gets the cover (FLAG_SECURE handles the recents card while someone is signed in).
 */
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AppState, Platform } from "react-native";
import type { AppStateStatus } from "react-native";
import type { AppLock, AppLockPhase } from "./deviceLock";

const noSubscription = () => () => {};
/** A build with no lock: the end-to-end one, or one without the native module. */
const open = (): AppLockPhase => "unlocked";

/** Whether the shell is taken away, not merely covered: nothing of it is rendered. */
export function lockHidesShell(phase: AppLockPhase): boolean {
  return phase === "checking" || phase === "locked" || phase === "noScreenLock";
}

/** Whether the cover goes over the mounted shell, for a phase, the app's state and the platform. */
export function lockCoversShell(
  phase: AppLockPhase,
  appState: AppStateStatus,
  os: typeof Platform.OS,
): boolean {
  if (lockHidesShell(phase) || os !== "ios") {
    return false;
  }
  return appState === "background" || appState === "inactive";
}

export function useAppLock(
  lock: AppLock | undefined,
  signedIn: boolean,
): {
  phase: AppLockPhase;
  locked: boolean;
  switcherCover: boolean;
} {
  const phase = useSyncExternalStore(
    lock ? lock.subscribe : noSubscription,
    lock ? lock.getPhase : open,
  );
  // React Native types `currentState` as a plain string; its values are the AppStateStatus ones.
  const [appState, setAppState] = useState<AppStateStatus>(
    () => (AppState.currentState as AppStateStatus | null) ?? "active",
  );
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (next) => {
      lock?.appStateChanged(next);
      setAppState(next);
    });
    return () => subscription.remove();
  }, [lock]);
  useEffect(() => {
    if (signedIn && phase === "checking") {
      void lock?.start();
    }
  }, [lock, signedIn, phase]);
  // Once for each time it locks, and only in front: a prompt asked for from the background fails.
  const asked = useRef(false);
  useEffect(() => {
    if (phase !== "locked") {
      asked.current = false;
    } else if (signedIn && appState === "active" && !asked.current) {
      asked.current = true;
      void lock?.unlock();
    }
  }, [lock, signedIn, phase, appState]);
  // Back from the phone's settings, where a screen lock may have been set.
  useEffect(() => {
    if (signedIn && phase === "noScreenLock" && appState === "active") {
      void lock?.unlock();
    }
  }, [lock, signedIn, phase, appState]);
  return {
    phase,
    locked: lockHidesShell(phase),
    switcherCover: lockCoversShell(phase, appState, Platform.OS),
  };
}
