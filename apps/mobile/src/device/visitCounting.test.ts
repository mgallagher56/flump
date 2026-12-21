import { VISIT_COUNTING_OFF_KEY } from "./storageKeys";
import type { SyncSecureStoreLike } from "./themePreference";
import {
  createVisitCountingChoice,
  createVisitCountingStore,
  memoryVisitCountingStore,
} from "./visitCounting";

function fakeStore(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  const store = {
    getItem: jest.fn((key: string) => values.get(key) ?? null),
    setItemAsync: jest.fn(async (key: string, value: string) => {
      values.set(key, value);
    }),
    deleteItemAsync: jest.fn(async (key: string) => {
      values.delete(key);
    }),
  } satisfies SyncSecureStoreLike;
  return { store, values };
}

describe("createVisitCountingStore", () => {
  it("is on (not off) when nothing is stored: counting is on by default", () => {
    const { store } = fakeStore();
    expect(createVisitCountingStore(store, 7).readOff()).toBe(false);
  });

  it("is off when the key is stored", () => {
    const { store } = fakeStore({ [VISIT_COUNTING_OFF_KEY]: "off" });
    expect(createVisitCountingStore(store, 7).readOff()).toBe(true);
  });

  it("counts nothing when the store cannot be read", () => {
    const { store } = fakeStore();
    store.getItem.mockImplementation(() => {
      throw new Error("Keychain locked");
    });
    expect(createVisitCountingStore(store, 7).readOff()).toBe(true);
  });

  it("stores off as the key and removes it when switched on again, so nothing is kept for a non-objector", async () => {
    const { store, values } = fakeStore();
    const prefs = createVisitCountingStore(store, 7);
    await prefs.writeOff(true);
    expect(store.setItemAsync).toHaveBeenCalledWith(VISIT_COUNTING_OFF_KEY, "off", {
      keychainAccessible: 7,
    });
    await prefs.writeOff(false);
    expect(store.deleteItemAsync).toHaveBeenCalledWith(VISIT_COUNTING_OFF_KEY, {
      keychainAccessible: 7,
    });
    expect(values.size).toBe(0);
  });

  it("never throws when a write fails", async () => {
    const { store } = fakeStore();
    store.setItemAsync.mockRejectedValue(new Error("full"));
    await expect(createVisitCountingStore(store, 7).writeOff(true)).resolves.toBeUndefined();
  });
});

describe("createVisitCountingChoice", () => {
  it("reads the stored choice once, then holds the person's change at once and tells listeners", async () => {
    const store = memoryVisitCountingStore(false);
    const readOff = jest.spyOn(store, "readOff");
    const writeOff = jest.spyOn(store, "writeOff");
    const choice = createVisitCountingChoice(store);
    const listener = jest.fn();
    const stop = choice.subscribe(listener);
    expect(choice.isOff()).toBe(false);
    expect(choice.isOff()).toBe(false);
    expect(readOff).toHaveBeenCalledTimes(1);
    choice.setOff(true);
    expect(choice.isOff()).toBe(true);
    expect(writeOff.mock.calls).toEqual([[true]]);
    expect(listener).toHaveBeenCalledTimes(1);
    stop();
    choice.setOff(false);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(choice.isOff()).toBe(false);
  });
});
