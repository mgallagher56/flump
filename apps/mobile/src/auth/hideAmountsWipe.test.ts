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
import { createDeviceHousekeeping } from "./deviceHousekeeping";
import { deviceKeys } from "./deviceKeys";
import { createHideAmounts } from "./hideAmounts";
import { INSTALL_MARKER_KEY, INSTALL_MARKER_VALUE, wipeAfterReinstall } from "./reinstall";
import type { PreferencesLike } from "./reinstall";
import type { SecureStoreLike } from "./tokenStore";

/**
 * E12 S18 ruling 2: the hide amounts flag goes wherever the app lock flag goes: sign-out, session
 * end and deletion (the session's device wipe) and the iOS reinstall wipe.
 */
function memoryStore(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  const store: SecureStoreLike & { values: Map<string, string>; deleteItemAsync: jest.Mock } = {
    getItemAsync: jest.fn(async (key: string) => values.get(key) ?? null),
    setItemAsync: jest.fn(async (key: string, value: string) => {
      values.set(key, value);
    }),
    deleteItemAsync: jest.fn(async (key: string) => {
      values.delete(key);
    }),
    values,
  };
  return store;
}

function preferences() {
  const values = new Map<string, string>();
  const prefs: PreferencesLike & { values: Map<string, string> } = {
    get: (key: string) => values.get(key),
    set: (next: Readonly<Record<string, string>>) => {
      for (const [key, value] of Object.entries(next)) {
        values.set(key, value);
      }
    },
    values,
  };
  return prefs;
}

const noSplitLink = { clearSaved: async () => true };

describe("the hide amounts flag is wiped with the app lock flag (E12 S18)", () => {
  it("the device wipe (sign-out, session end, deletion) clears it and turns hiding off", async () => {
    const store = memoryStore({ [HIDE_AMOUNTS_KEY]: "on" });
    const hide = createHideAmounts({ store, accessible: 0 });
    await hide.start();
    expect(hide.getPhase()).toBe("on");
    const order: Array<string> = [];
    const housekeeping = createDeviceHousekeeping({
      sweepExports: async () => {
        order.push("sweep");
      },
      clearLock: async () => {
        order.push("lock");
      },
      clearHideAmounts: async () => {
        order.push("hide");
        await hide.clear();
      },
    });
    await housekeeping.wipe();
    expect(order).toEqual(["lock", "hide", "sweep"]);
    expect(store.values.has(HIDE_AMOUNTS_KEY)).toBe(false);
    expect(hide.getPhase()).toBe("off");
  });

  it("launch never clears it: a cold start must find it to hide", async () => {
    const clearHideAmounts = jest.fn(async () => {});
    await createDeviceHousekeeping({
      sweepExports: async () => {},
      clearLock: async () => {},
      clearHideAmounts,
    }).onLaunch();
    expect(clearHideAmounts).not.toHaveBeenCalled();
  });

  it("a failing clear stops nothing", async () => {
    const sweepExports = jest.fn(async () => {});
    await expect(
      createDeviceHousekeeping({
        sweepExports,
        clearLock: async () => {},
        clearHideAmounts: async () => {
          throw new Error("store");
        },
      }).wipe(),
    ).resolves.toBeUndefined();
    expect(sweepExports).toHaveBeenCalledTimes(1);
  });

  it("the reinstall wipe clears it after the S9 keys", async () => {
    const store = memoryStore({ [HIDE_AMOUNTS_KEY]: "on", [THEME_KEY]: "dark" });
    const prefs = preferences();
    await wipeAfterReinstall(prefs, { clear: async () => true }, deviceKeys(store, 7, noSplitLink));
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
    expect(store.values.size).toBe(0);
    expect(prefs.values.get(INSTALL_MARKER_KEY)).toBe(INSTALL_MARKER_VALUE);
  });

  it("a hide amounts flag that will not go leaves the marker unset", async () => {
    const store = memoryStore({ [HIDE_AMOUNTS_KEY]: "on" });
    store.deleteItemAsync.mockImplementation(async (key: string) => {
      if (key === HIDE_AMOUNTS_KEY) {
        throw new Error("busy");
      }
    });
    const prefs = preferences();
    await wipeAfterReinstall(prefs, { clear: async () => true }, deviceKeys(store, 7, noSplitLink));
    expect(prefs.values.has(INSTALL_MARKER_KEY)).toBe(false);
  });
});
