import type { AppStateStatus } from "react-native";
import type { AppLockPhase } from "./deviceLock";
import { lockCoversShell, lockHidesShell } from "./useAppLock";

describe("lockHidesShell", () => {
  it.each<[AppLockPhase, boolean]>([
    // Locked, or still reading the flag on a cold start: nothing of the shell is rendered.
    ["checking", true],
    ["locked", true],
    ["noScreenLock", true],
    // Unlocked or off: the shell stays mounted, whatever the app is doing.
    ["unlocked", false],
    ["off", false],
  ])("%s: hidden %s", (phase, hidden) => {
    expect(lockHidesShell(phase)).toBe(hidden);
  });
});

describe("lockCoversShell", () => {
  it.each<[AppLockPhase, AppStateStatus, boolean, "ios" | "android", boolean]>([
    // Unlocked on iOS: covered only away from the foreground, so the switcher snapshot is covered.
    ["unlocked", "active", false, "ios", false],
    ["unlocked", "inactive", false, "ios", true],
    ["unlocked", "background", false, "ios", true],
    // Not while the phone's own prompt is up.
    ["unlocked", "inactive", true, "ios", false],
    ["unlocked", "background", true, "ios", false],
    // Android: never, FLAG_SECURE blanks the recents card instead.
    ["unlocked", "background", false, "android", false],
    ["unlocked", "inactive", false, "android", false],
    // Off on iOS: covered too while signed in (S18, owner question 3).
    ["off", "background", false, "ios", true],
    // Locked (the shell is not rendered then): never.
    ["locked", "background", false, "ios", false],
  ])("%s, app %s, exempt %s, %s: covered %s", (phase, appState, exempt, os, covered) => {
    expect(lockCoversShell(phase, appState, exempt, os)).toBe(covered);
  });
});

describe("lockCoversShell (S18 cover rule)", () => {
  it.each<[AppLockPhase, AppStateStatus, boolean, "ios" | "android", boolean]>([
    // On iOS while signed in (shell mounted), background or inactive is always covered, phase off included.
    ["off", "active", false, "ios", false],
    ["off", "inactive", false, "ios", true],
    ["off", "background", false, "ios", true],
    // Only the phone's own prompt exempts the iOS cover.
    ["off", "inactive", true, "ios", false],
    ["off", "background", true, "ios", false],
    // Android never gets the cover.
    ["off", "background", false, "android", false],
    ["off", "inactive", false, "android", false],
    ["unlocked", "background", false, "android", false],
    ["unlocked", "inactive", false, "android", false],
  ])("%s, app %s, prompting %s, %s: covered %s", (phase, appState, prompting, os, covered) => {
    expect(lockCoversShell(phase, appState, prompting, os)).toBe(covered);
  });
});
