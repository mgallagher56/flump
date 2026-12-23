import type { AppStateStatus } from "react-native";
import type { AppLockPhase } from "./deviceLock";
import { lockCoversShell, lockHidesShell } from "./useAppLock";

describe("lockHidesShell", () => {
  it.each<[AppLockPhase, boolean]>([
    // Locked, or still asking the phone on a cold start: nothing of the shell is rendered.
    ["checking", true],
    ["locked", true],
    ["noScreenLock", true],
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
    // Locked, checking or no screen lock (the shell is not rendered then): never.
    ["locked", "background", "ios", false],
    ["checking", "background", "ios", false],
    ["checking", "inactive", "ios", false],
    ["noScreenLock", "background", "ios", false],
    ["noScreenLock", "inactive", "ios", false],
  ])("%s, app %s, %s: covered %s", (phase, appState, os, covered) => {
    expect(lockCoversShell(phase, appState, os)).toBe(covered);
  });
});
