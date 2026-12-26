import type { AppStateStatus } from "react-native";
import type { AppLockPhase } from "./deviceLock";
import { lockCoversShell, lockHidesShell } from "./useAppLock";

describe("lockHidesShell", () => {
  it.each<[AppLockPhase, boolean]>([
    ["checking", true],
    ["locked", true],
    ["setPin", true],
    ["offerBiometrics", true],
    ["signInNeeded", true],
    // Unlocked: the shell stays mounted, whatever the app is doing.
    ["unlocked", false],
  ])("%s: hidden %s", (phase, hidden) => {
    expect(lockHidesShell(phase)).toBe(hidden);
  });
});

describe("lockCoversShell", () => {
  it.each<[AppLockPhase, AppStateStatus, "ios" | "android", boolean]>([
    // Unlocked on iOS: covered only away from the foreground, so the switcher snapshot is covered.
    ["unlocked", "active", "ios", false],
    ["unlocked", "inactive", "ios", true],
    ["unlocked", "background", "ios", true],
    // Android: never, FLAG_SECURE blanks the recents card instead.
    ["unlocked", "background", "android", false],
    ["unlocked", "inactive", "android", false],
    ["locked", "background", "ios", false],
    ["checking", "background", "ios", false],
    ["checking", "inactive", "ios", false],
    ["setPin", "background", "ios", false],
    ["signInNeeded", "inactive", "ios", false],
  ])("%s, app %s, %s: covered %s", (phase, appState, os, covered) => {
    expect(lockCoversShell(phase, appState, os)).toBe(covered);
  });
});
