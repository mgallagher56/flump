import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { SECTION_OPEN_STORAGE_KEY } from "./optionalStorage";
import { getRememberedOpen, storeRememberedOpen, useRememberedOpen } from "./useRememberedOpen";

describe("useRememberedOpen", () => {
  beforeEach(() => window.localStorage.clear());
  afterEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it("is plain state without a key and stores nothing", () => {
    const { result } = renderHook(() => useRememberedOpen(undefined, false));
    act(() => result.current[1](true));
    expect(result.current[0]).toBe(true);
    expect(window.localStorage.length).toBe(0);
  });

  it("drops anything stored that is not a map of booleans", () => {
    window.localStorage.setItem(SECTION_OPEN_STORAGE_KEY, "not json");
    expect(getRememberedOpen("a")).toBeUndefined();
    window.localStorage.setItem(SECTION_OPEN_STORAGE_KEY, "[true]");
    expect(getRememberedOpen("0")).toBeUndefined();
    window.localStorage.setItem(SECTION_OPEN_STORAGE_KEY, '{"a":"yes","b":true}');
    expect(getRememberedOpen("a")).toBeUndefined();
    expect(getRememberedOpen("b")).toBe(true);
  });

  it("keeps working when storage refuses a write", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("QuotaExceededError");
    });
    expect(() => storeRememberedOpen("a", true, false)).not.toThrow();
    const { result } = renderHook(() => useRememberedOpen("a", false));
    act(() => result.current[1](true));
    expect(result.current[0]).toBe(true);
  });

  it("reads the default once, so a later default change does not flip what is stored", () => {
    const { result, rerender } = renderHook(({ open }) => useRememberedOpen("a", open), {
      initialProps: { open: false },
    });
    rerender({ open: true });
    expect(result.current[0]).toBe(false);
    act(() => result.current[1](true));
    expect(window.localStorage.getItem(SECTION_OPEN_STORAGE_KEY)).toBe('{"a":true}');
  });

  it("goes back to the default when the key changes to one with nothing stored", () => {
    window.localStorage.setItem(SECTION_OPEN_STORAGE_KEY, '{"a":true}');
    const { result, rerender } = renderHook(({ key }) => useRememberedOpen(key, false), {
      initialProps: { key: "a" },
    });
    expect(result.current[0]).toBe(true);
    rerender({ key: "b" });
    expect(result.current[0]).toBe(false);
  });

  it("does not store an opening the reader did not choose", () => {
    const { result } = renderHook(() => useRememberedOpen("a", false));
    act(() => result.current[1](true, false));
    expect(result.current[0]).toBe(true);
    expect(window.localStorage.getItem(SECTION_OPEN_STORAGE_KEY)).toBeNull();
  });
});
