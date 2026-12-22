import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { useScrollingDown } from "./useScrollingDown";

const scrollTo = (y: number): void => {
  act(() => {
    Object.defineProperty(window, "scrollY", { configurable: true, value: y });
    window.dispatchEvent(new Event("scroll"));
  });
};

describe("useScrollingDown", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    Object.defineProperty(window, "scrollY", { configurable: true, value: 0 });
  });
  afterEach(() => vi.useRealTimers());

  it("is true on the way down, and false once the page turns upwards", () => {
    const { result } = renderHook(() => useScrollingDown());
    expect(result.current).toBe(false);
    scrollTo(40);
    expect(result.current).toBe(true);
    scrollTo(20);
    expect(result.current).toBe(false);
  });

  it("is false again once the page has held still", () => {
    const { result } = renderHook(() => useScrollingDown());
    scrollTo(40);
    act(() => {
      vi.advanceTimersByTime(200);
    });
    expect(result.current).toBe(true);
    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(result.current).toBe(false);
  });

  it("ignores a resting finger and the bounce past the top", () => {
    const { result } = renderHook(() => useScrollingDown());
    scrollTo(3);
    expect(result.current).toBe(false);
    scrollTo(-60);
    scrollTo(0);
    expect(result.current).toBe(false);
  });
});
