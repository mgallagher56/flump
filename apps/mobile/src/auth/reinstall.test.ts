import {
  CHECK_IN_REMINDER_ID_KEY,
  CHECK_IN_REMINDER_KEY,
  DATE_REMINDERS_KEY,
  DEVICE_LOCK_KEY,
  HIDE_AMOUNTS_KEY,
  MOTION_KEY,
  OFFLINE_CACHE_KEY,
  OUTBOX_KEY,
  PLUS_CUSTOMER_KEY,
  SECTION_OPEN_KEY,
  SIGN_IN_DEVICE_KEY,
  THEME_KEY,
  WIDGET_CHOICES_KEY,
} from "../device/storageKeys";
import { deviceKeys } from "./deviceKeys";
import { INSTALL_MARKER_KEY, INSTALL_MARKER_VALUE, wipeAfterReinstall } from "./reinstall";
import type { PreferencesLike } from "./reinstall";

function preferences(initial: Record<string, unknown> = {}) {
  const values = { ...initial };
  const prefs: PreferencesLike & { values: Record<string, unknown> } = {
    get: jest.fn((key: string) => values[key]),
    set: jest.fn((next: Record<string, unknown>) => Object.assign(values, next)),
    values,
  };
  return prefs;
}

/**
 * What iOS hands back on the next launch: React Native's `Settings` reads NSUserDefaults through
 * `RCTJSONClean`, which turns every number and boolean into a double, so a stored `true` comes back
 * as `1`. Strings come back as they were.
 */
function relaunched(prefs: { values: Record<string, unknown> }) {
  const roundTripped = Object.fromEntries(
    Object.entries(prefs.values).map(([key, value]) => [
      key,
      typeof value === "boolean" || typeof value === "number" ? Number(value) : value,
    ]),
  );
  return preferences(roundTripped);
}

describe("wipeAfterReinstall", () => {
  it("a cold start after the first launch clears nothing, as iOS reads the marker back", async () => {
    const firstLaunch = preferences();
    const tokens = { clear: jest.fn(async () => true) };
    await wipeAfterReinstall(firstLaunch, tokens);
    expect(tokens.clear).toHaveBeenCalledTimes(1);

    // Signed in, then the app is killed and opened again: the refresh token must survive.
    await wipeAfterReinstall(relaunched(firstLaunch), tokens);
    expect(tokens.clear).toHaveBeenCalledTimes(1);
  });

  it("first launch of an installation (no marker): clears the store, then sets the marker", async () => {
    const prefs = preferences();
    const order: Array<string> = [];
    const tokens = {
      clear: jest.fn(async () => {
        order.push(`clear, marker ${String(prefs.values[INSTALL_MARKER_KEY])}`);
        return true;
      }),
    };
    await wipeAfterReinstall(prefs, tokens);
    expect(order).toEqual(["clear, marker undefined"]);
    expect(prefs.values[INSTALL_MARKER_KEY]).toBe(INSTALL_MARKER_VALUE);
  });

  it("a later launch (marker set) clears nothing", async () => {
    const tokens = { clear: jest.fn(async () => true) };
    await wipeAfterReinstall(preferences({ [INSTALL_MARKER_KEY]: INSTALL_MARKER_VALUE }), tokens);
    expect(tokens.clear).not.toHaveBeenCalled();
  });

  it.each([
    ["a string", "true"],
    ["a number", 1],
    // An earlier build's boolean marker, as iOS reads it back: one more wipe, then the string.
    ["the boolean true", true],
  ])("a marker that is %s is not trusted: the store is cleared", async (_name, value) => {
    const tokens = { clear: jest.fn(async () => true) };
    await wipeAfterReinstall(preferences({ [INSTALL_MARKER_KEY]: value }), tokens);
    expect(tokens.clear).toHaveBeenCalledTimes(1);
  });

  it("a failed clear leaves the marker unset, so the next launch tries again", async () => {
    const prefs = preferences();
    const tokens = { clear: jest.fn(async () => false) };
    await wipeAfterReinstall(prefs, tokens);
    expect(prefs.set).not.toHaveBeenCalled();
    tokens.clear.mockResolvedValue(true);
    await wipeAfterReinstall(prefs, tokens);
    expect(tokens.clear).toHaveBeenCalledTimes(2);
    expect(prefs.values[INSTALL_MARKER_KEY]).toBe(INSTALL_MARKER_VALUE);
  });

  it("unreadable preferences change nothing and do not throw", async () => {
    const tokens = { clear: jest.fn(async () => true) };
    const broken: PreferencesLike = {
      get: () => {
        throw new Error("no preferences");
      },
      set: jest.fn(),
    };
    await expect(wipeAfterReinstall(broken, tokens)).resolves.toBeUndefined();
    expect(tokens.clear).not.toHaveBeenCalled();
  });
});

const noSplitLink = { clearSaved: async () => true };

describe("the device keys after a reinstall (E12 S9)", () => {
  it("the first launch clears the theme and motion choices, the app lock flag, the cache key and the hide amounts flag too, then sets the marker", async () => {
    const prefs = preferences();
    const tokens = { clear: jest.fn(async () => true) };
    const store = {
      getItemAsync: jest.fn(async () => null),
      setItemAsync: jest.fn(async () => {}),
      deleteItemAsync: jest.fn(async () => {}),
    };
    await wipeAfterReinstall(prefs, tokens, deviceKeys(store, 7, noSplitLink));
    expect(store.deleteItemAsync.mock.calls).toEqual([
      [THEME_KEY, { keychainAccessible: 7 }],
      [MOTION_KEY, { keychainAccessible: 7 }],
      [DEVICE_LOCK_KEY, { keychainAccessible: 7 }],
      [OFFLINE_CACHE_KEY, { keychainAccessible: 7 }],
      [OUTBOX_KEY, { keychainAccessible: 7 }],
      [HIDE_AMOUNTS_KEY, { keychainAccessible: 7 }],
      [CHECK_IN_REMINDER_KEY, { keychainAccessible: 7 }],
      [CHECK_IN_REMINDER_ID_KEY, { keychainAccessible: 7 }],
      [DATE_REMINDERS_KEY, { keychainAccessible: 7 }],
      [SECTION_OPEN_KEY, { keychainAccessible: 7 }],
      [PLUS_CUSTOMER_KEY, { keychainAccessible: 7 }],
      [SIGN_IN_DEVICE_KEY, { keychainAccessible: 7 }],
      [WIDGET_CHOICES_KEY, { keychainAccessible: 7 }],
    ]);
    expect(prefs.values[INSTALL_MARKER_KEY]).toBe(INSTALL_MARKER_VALUE);
  });

  it("a key that will not go leaves the marker unset, so the next launch tries again", async () => {
    const prefs = preferences();
    const tokens = { clear: jest.fn(async () => true) };
    const store = {
      getItemAsync: jest.fn(async () => null),
      setItemAsync: jest.fn(async () => {}),
      deleteItemAsync: jest.fn(async (key: string) => {
        if (key === DEVICE_LOCK_KEY) {
          throw new Error("busy");
        }
      }),
    };
    await wipeAfterReinstall(prefs, tokens, deviceKeys(store, 7, noSplitLink));
    // The theme still went; only the marker waits.
    expect(store.deleteItemAsync).toHaveBeenCalledWith(THEME_KEY, { keychainAccessible: 7 });
    expect(prefs.set).not.toHaveBeenCalled();
  });

  it("a later launch clears no device key", async () => {
    const store = {
      getItemAsync: jest.fn(async () => null),
      setItemAsync: jest.fn(async () => {}),
      deleteItemAsync: jest.fn(async () => {}),
    };
    const tokens = { clear: jest.fn(async () => true) };
    await wipeAfterReinstall(
      preferences({ [INSTALL_MARKER_KEY]: INSTALL_MARKER_VALUE }),
      tokens,
      deviceKeys(store, 7, noSplitLink),
    );
    expect(store.deleteItemAsync).not.toHaveBeenCalled();
  });
});
