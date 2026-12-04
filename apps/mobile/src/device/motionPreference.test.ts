import { createMotionPreferenceStore, memoryMotionPreferenceStore } from "./motionPreference";
import { MOTION_KEY, THEME_KEY } from "./storageKeys";
import type { SyncSecureStoreLike } from "./themePreference";

const ACCESSIBLE = 7; // Stands in for expo-secure-store's WHEN_UNLOCKED_THIS_DEVICE_ONLY.

/** expo-secure-store in memory. */
function memoryStore(initial: Record<string, string> = {}) {
  const items = new Map(Object.entries(initial));
  const store: SyncSecureStoreLike = {
    getItem: jest.fn((key: string) => items.get(key) ?? null),
    setItemAsync: jest.fn(async (key: string, value: string) => {
      items.set(key, value);
    }),
    deleteItemAsync: jest.fn(async (key: string) => {
      items.delete(key);
    }),
  };
  return { store, items };
}

describe("the stored Reduce motion choice", () => {
  it("has its own key, not the theme's", () => {
    expect(MOTION_KEY).toBe("flump.motion");
    expect(MOTION_KEY).not.toBe(THEME_KEY);
  });

  it.each([
    [undefined, false],
    ["reduce", true],
    ["on", false],
    ["", false],
  ])("reads %p as %p, at once, so the first frame knows", (stored, expected) => {
    const { store } = memoryStore(stored === undefined ? {} : { [MOTION_KEY]: stored });
    expect(createMotionPreferenceStore(store, ACCESSIBLE).read()).toBe(expected);
    expect(store.getItem).toHaveBeenCalledWith(MOTION_KEY, { keychainAccessible: ACCESSIBLE });
  });

  it("reads off (follow the phone) when the store cannot be read", () => {
    const { store } = memoryStore({ [MOTION_KEY]: "reduce" });
    jest.mocked(store.getItem).mockImplementation(() => {
      throw new Error("locked");
    });
    expect(createMotionPreferenceStore(store, ACCESSIBLE).read()).toBe(false);
  });

  it("writes on as reduce and off as no value, with the keychain option", async () => {
    const { store, items } = memoryStore();
    const motion = createMotionPreferenceStore(store, ACCESSIBLE);
    await motion.write(true);
    expect(items.get(MOTION_KEY)).toBe("reduce");
    expect(store.setItemAsync).toHaveBeenCalledWith(MOTION_KEY, "reduce", {
      keychainAccessible: ACCESSIBLE,
    });
    await motion.write(false);
    expect(items.has(MOTION_KEY)).toBe(false);
    expect(store.deleteItemAsync).toHaveBeenCalledWith(MOTION_KEY, {
      keychainAccessible: ACCESSIBLE,
    });
  });

  it("never throws when the write fails", async () => {
    const { store } = memoryStore();
    jest.mocked(store.setItemAsync).mockRejectedValue(new Error("busy"));
    await expect(createMotionPreferenceStore(store, ACCESSIBLE).write(true)).resolves.toBe(
      undefined,
    );
  });

  it("the memory store keeps the last choice", async () => {
    const motion = memoryMotionPreferenceStore();
    expect(motion.read()).toBe(false);
    await motion.write(true);
    expect(motion.read()).toBe(true);
  });
});
