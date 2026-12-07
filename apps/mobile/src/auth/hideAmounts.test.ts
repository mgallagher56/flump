import { HIDE_AMOUNTS_KEY } from "../device/storageKeys";
import { createHideAmounts } from "./hideAmounts";
import { createScreenCaptureGuard } from "./screenCaptureGuard";
import type { SecureStoreLike } from "./tokenStore";

function memoryStore(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  const store: SecureStoreLike & {
    values: Map<string, string>;
    getItemAsync: jest.Mock;
    setItemAsync: jest.Mock;
    deleteItemAsync: jest.Mock;
  } = {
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

function harness(initial: Record<string, string> = {}) {
  const store = memoryStore(initial);
  const capture = { prevent: jest.fn(async () => {}), allow: jest.fn(async () => {}) };
  const guard = createScreenCaptureGuard(capture);
  const hide = createHideAmounts({ store, accessible: 7, screenCapture: guard });
  return { store, capture, guard, hide };
}

/** Lets the guard's native calls settle. */
const flush = () =>
  new Promise((resolve) => {
    setImmediate(resolve);
  });

describe("hide amounts on this phone (E12 S18 ruling 2)", () => {
  beforeEach(() => jest.useRealTimers());

  it("checks first, then is off with no flag stored", async () => {
    const h = harness();
    expect(h.hide.getPhase()).toBe("checking");
    await h.hide.start();
    expect(h.hide.getPhase()).toBe("off");
    expect(h.store.getItemAsync).toHaveBeenCalledWith(HIDE_AMOUNTS_KEY, { keychainAccessible: 7 });
  });

  it("only the exact value on counts", async () => {
    for (const [flag, phase] of [
      ["on", "on"],
      ["On", "off"],
      ["true", "off"],
      ["", "off"],
      [" on", "off"],
    ] as const) {
      const h = harness({ [HIDE_AMOUNTS_KEY]: flag });
      await h.hide.start();
      expect([flag, h.hide.getPhase()]).toEqual([flag, phase]);
    }
  });

  it("a store that cannot be read counts as on for this run and writes nothing", async () => {
    const h = harness();
    h.store.getItemAsync.mockRejectedValueOnce(new Error("locked keychain"));
    await h.hide.start();
    expect(h.hide.getPhase()).toBe("on");
    expect(h.store.setItemAsync).not.toHaveBeenCalled();
    expect(h.store.deleteItemAsync).not.toHaveBeenCalled();
  });

  it("turning it on hides at once, then stores on; off removes the flag", async () => {
    const h = harness();
    await h.hide.start();
    const heard: Array<string> = [];
    h.hide.subscribe((phase) => heard.push(phase));
    const turning = h.hide.turnOn();
    // Hidden before the store answers: no request, nothing to wait for.
    expect(h.hide.getPhase()).toBe("on");
    await turning;
    expect(h.store.values.get(HIDE_AMOUNTS_KEY)).toBe("on");
    expect(h.store.setItemAsync).toHaveBeenCalledWith(HIDE_AMOUNTS_KEY, "on", {
      keychainAccessible: 7,
    });
    await h.hide.turnOff();
    expect(h.hide.getPhase()).toBe("off");
    expect(h.store.values.has(HIDE_AMOUNTS_KEY)).toBe(false);
    expect(heard).toEqual(["on", "off"]);
  });

  it("a write that fails still hides for this run", async () => {
    const h = harness();
    await h.hide.start();
    h.store.setItemAsync.mockRejectedValueOnce(new Error("busy"));
    await h.hide.turnOn();
    expect(h.hide.getPhase()).toBe("on");
  });

  it("an off whose delete fails empties the flag, which reads as off", async () => {
    const h = harness({ [HIDE_AMOUNTS_KEY]: "on" });
    await h.hide.start();
    h.store.deleteItemAsync.mockRejectedValueOnce(new Error("busy"));
    await h.hide.turnOff();
    expect(h.store.values.get(HIDE_AMOUNTS_KEY)).toBe("");
  });

  it("clear (sign-out, session end, deletion) turns it off and removes the flag", async () => {
    const h = harness({ [HIDE_AMOUNTS_KEY]: "on" });
    await h.hide.start();
    expect(h.hide.getPhase()).toBe("on");
    await h.hide.clear();
    expect(h.hide.getPhase()).toBe("off");
    expect(h.store.values.has(HIDE_AMOUNTS_KEY)).toBe(false);
  });

  it("cleared while the flag is read: stays off", async () => {
    const h = harness({ [HIDE_AMOUNTS_KEY]: "on" });
    const starting = h.hide.start();
    await h.hide.clear();
    await starting;
    expect(h.hide.getPhase()).toBe("off");
  });

  it("start runs once: a second start reads nothing", async () => {
    const h = harness();
    await h.hide.start();
    await h.hide.turnOn();
    await h.hide.start();
    expect(h.store.getItemAsync).toHaveBeenCalledTimes(1);
    expect(h.hide.getPhase()).toBe("on");
  });
});

describe("hide amounts holds the screen capture guard (E12 S18 ruling 4)", () => {
  beforeEach(() => jest.useRealTimers());

  it("holds hideAmounts while on and releases it when off", async () => {
    const h = harness();
    await h.hide.start();
    expect(h.guard.held().has("hideAmounts")).toBe(false);
    await h.hide.turnOn();
    expect([...h.guard.held()]).toEqual(["hideAmounts"]);
    await flush();
    expect(h.capture.prevent).toHaveBeenCalledTimes(1);
    await h.hide.turnOff();
    expect(h.guard.held().size).toBe(0);
    await flush();
    expect(h.capture.allow).toHaveBeenCalledTimes(1);
  });

  it("holds from a cold start with the flag on, and from a failed read", async () => {
    const stored = harness({ [HIDE_AMOUNTS_KEY]: "on" });
    await stored.hide.start();
    expect(stored.guard.held().has("hideAmounts")).toBe(true);
    const unreadable = harness();
    unreadable.store.getItemAsync.mockRejectedValueOnce(new Error("locked"));
    await unreadable.hide.start();
    expect(unreadable.guard.held().has("hideAmounts")).toBe(true);
  });

  it("clear releases the reason", async () => {
    const h = harness({ [HIDE_AMOUNTS_KEY]: "on" });
    await h.hide.start();
    await h.hide.clear();
    expect(h.guard.held().has("hideAmounts")).toBe(false);
  });

  it("leaves another reason alone", async () => {
    const h = harness();
    h.guard.hold("appLock");
    await h.hide.start();
    await h.hide.turnOn();
    await h.hide.turnOff();
    expect([...h.guard.held()]).toEqual(["appLock"]);
  });
});
