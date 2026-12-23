// @vitest-environment node
import { describe, expect, it, vi } from "vite-plus/test";
import {
  isOptionalStorageOff,
  optionalLocalStorage,
  optionalSessionStorage,
  setOptionalStorageOff,
  subscribeOptionalStorage,
} from "./optionalStorage";

describe("optional storage on the server", () => {
  it("has no window, so there is no storage, no objection and nothing to listen to", () => {
    expect(typeof window).toBe("undefined");
    expect(isOptionalStorageOff()).toBe(false);
    expect(optionalSessionStorage()).toBeNull();
    expect(optionalLocalStorage()).toBeNull();
    expect(() => setOptionalStorageOff(true)).not.toThrow();
    const listener = vi.fn();
    expect(() => subscribeOptionalStorage(listener)()).not.toThrow();
    expect(listener).not.toHaveBeenCalled();
  });
});
