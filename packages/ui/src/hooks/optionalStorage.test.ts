import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import {
  isOptionalStorageOff,
  OPTIONAL_STORAGE_KEY,
  optionalLocalStorage,
  optionalSessionStorage,
  setOptionalStorageOff,
  subscribeOptionalStorage,
} from "./optionalStorage";
import { clearSceneSettled, isSceneSettled, markSceneSettled } from "./useSceneSettle";
import { clearStoredStepCount, getStoredStepCount, storeStepCount } from "./useSetupProgressOnce";

/** What a browser that blocks storage does when the page reads it. */
const blocked = (): never => {
  throw new DOMException("The operation is insecure.", "SecurityError");
};

describe("optionalStorage", () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });
  afterEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  it("allows optional storage until the person objects", () => {
    expect(isOptionalStorageOff()).toBe(false);
    expect(optionalSessionStorage()).toBe(window.sessionStorage);
    setOptionalStorageOff(true);
    expect(isOptionalStorageOff()).toBe(true);
    expect(optionalSessionStorage()).toBeNull();
  });

  it("hands out localStorage for optional keys until the person objects, then clears them", () => {
    expect(optionalLocalStorage()).toBe(window.localStorage);
    window.localStorage.setItem("flump.section-open", '{"budget.money-lasts":true}');
    window.localStorage.setItem("flump-theme-kept", "dark");
    setOptionalStorageOff(true);
    expect(optionalLocalStorage()).toBeNull();
    expect(window.localStorage.getItem("flump.section-open")).toBeNull();
    // Keys that are not optional stay.
    expect(window.localStorage.getItem("flump-theme-kept")).toBe("dark");
  });

  it("treats any other stored value as not objected", () => {
    window.localStorage.setItem(OPTIONAL_STORAGE_KEY, "on");
    expect(isOptionalStorageOff()).toBe(false);
  });

  it("tells subscribers about each change and stops after unsubscribe", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeOptionalStorage(listener);
    setOptionalStorageOff(true);
    setOptionalStorageOff(false);
    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribe();
    setOptionalStorageOff(true);
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it("gives null, and never throws, where the browser blocks storage", () => {
    const session = vi.spyOn(window, "sessionStorage", "get").mockImplementation(blocked);
    const local = vi.spyOn(window, "localStorage", "get").mockImplementation(blocked);
    try {
      expect(optionalSessionStorage()).toBeNull();
      expect(optionalLocalStorage()).toBeNull();
      expect(getStoredStepCount()).toBeNull();
      expect(clearStoredStepCount).not.toThrow();
      expect(clearSceneSettled).not.toThrow();
    } finally {
      session.mockRestore();
      local.mockRestore();
    }
  });

  it("clears this tab's optional keys when another tab switches optional storage off", () => {
    storeStepCount(2);
    window.sessionStorage.setItem("unrelated", "kept");
    // What the browser sends this tab after the other tab wrote the choice.
    window.localStorage.setItem(OPTIONAL_STORAGE_KEY, "off");
    window.dispatchEvent(
      new StorageEvent("storage", { key: OPTIONAL_STORAGE_KEY, newValue: "off" }),
    );
    expect(window.sessionStorage.getItem("flump.setup-step-count")).toBeNull();
    expect(window.sessionStorage.getItem("unrelated")).toBe("kept");
  });

  it("keeps this tab's optional keys when another tab switches it back on", () => {
    storeStepCount(2);
    window.dispatchEvent(
      new StorageEvent("storage", { key: OPTIONAL_STORAGE_KEY, newValue: null }),
    );
    expect(window.sessionStorage.getItem("flump.setup-step-count")).toBe("2");
  });

  it("stops the setup step count being written or read once off", () => {
    storeStepCount(3);
    expect(getStoredStepCount()).toBe(3);
    setOptionalStorageOff(true);
    expect(window.sessionStorage.getItem("flump.setup-step-count")).toBeNull();
    storeStepCount(4);
    expect(window.sessionStorage.getItem("flump.setup-step-count")).toBeNull();
    expect(getStoredStepCount()).toBeNull();
  });

  it("stops scene flags reaching sessionStorage once off, while the page still remembers them", () => {
    setOptionalStorageOff(true);
    markSceneSettled("optional-storage-test-scene");
    expect(window.sessionStorage.length).toBe(0);
    // Held in memory for this page view, so the animation still plays once.
    expect(isSceneSettled("optional-storage-test-scene")).toBe(true);
  });
});

const fromAnotherTab = (key: string | null, newValue: string | null) =>
  window.dispatchEvent(new StorageEvent("storage", { key, newValue }));

describe("optionalStorage edges", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  it("has no optional localStorage, and no objection to read, when storage is blocked", () => {
    // A stand-in window: a getter that throws on the real one reads as undefined in the test VM.
    const blocked = vi.fn((): Storage => {
      throw new DOMException("The operation is insecure.", "SecurityError");
    });
    vi.stubGlobal("window", {
      get localStorage() {
        return blocked();
      },
    });
    expect(isOptionalStorageOff()).toBe(false);
    expect(optionalLocalStorage()).toBeNull();
    expect(blocked).toHaveBeenCalled();
  });

  it("has no optional sessionStorage in a browser without one", () => {
    vi.spyOn(window, "sessionStorage", "get").mockReturnValue(
      // @ts-expect-error -- an embedded browser can leave it undefined, which the type rules out.
      undefined,
    );
    expect(optionalSessionStorage()).toBeNull();
  });

  it("keeps what is stored when the person allows optional storage again", () => {
    window.sessionStorage.setItem("flump.setup-step-count", "2");
    window.localStorage.setItem("flump.section-open", "{}");
    setOptionalStorageOff(false);
    expect(window.sessionStorage.getItem("flump.setup-step-count")).toBe("2");
    expect(window.localStorage.getItem("flump.section-open")).toBe("{}");
  });

  it("tells subscribers about another tab's choice or cleared storage, and nothing else", () => {
    const listener = vi.fn();
    const stop = subscribeOptionalStorage(listener);
    fromAnotherTab("flump-theme", "off");
    expect(listener).not.toHaveBeenCalled();
    fromAnotherTab(OPTIONAL_STORAGE_KEY, "off");
    expect(listener).toHaveBeenCalledTimes(1);
    fromAnotherTab(null, null);
    expect(listener).toHaveBeenCalledTimes(2);
    stop();
    fromAnotherTab(OPTIONAL_STORAGE_KEY, "off");
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it("keeps this tab's optional keys when another tab turns off something else", () => {
    storeStepCount(2);
    fromAnotherTab("flump-theme", "off");
    expect(window.sessionStorage.getItem("flump.setup-step-count")).toBe("2");
  });

  it("watches other tabs with one listener, however often storage is used", async () => {
    vi.resetModules();
    const fresh = await import("./optionalStorage");
    const add = vi.spyOn(window, "addEventListener");
    fresh.optionalSessionStorage();
    fresh.optionalSessionStorage();
    fresh.optionalSessionStorage();
    expect(add.mock.calls.filter(([type]) => type === "storage")).toHaveLength(1);
  });
});
