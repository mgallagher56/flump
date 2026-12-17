import { renderHook } from "@testing-library/react";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { useEntitlementPoll } from "./useEntitlementPoll";

/** Moves the fake clock on, inside act so the hook's updates land. */
const advance = (ms: number) => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
};

describe("useEntitlementPoll", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("reads every 2 seconds while not Plus, then stops at 30 seconds with timeout", () => {
    const load = vi.fn();
    const { result } = renderHook(() => useEntitlementPoll(false, load));
    expect(result.current).toBe("checking");
    expect(load).not.toHaveBeenCalled();

    advance(1999);
    expect(load).toHaveBeenCalledTimes(0);
    advance(1);
    expect(load).toHaveBeenCalledTimes(1);

    // 29,999 ms in: reads at 2, 4, ... 28 seconds, 14 in all, still checking.
    advance(27_999);
    expect(load).toHaveBeenCalledTimes(14);
    expect(result.current).toBe("checking");

    advance(1);
    expect(result.current).toBe("timeout");
    const calls = load.mock.calls.length;
    advance(60_000);
    expect(load).toHaveBeenCalledTimes(calls);
  });

  it("stops reading as soon as Plus shows", () => {
    const load = vi.fn();
    const { result, rerender } = renderHook(({ plus }) => useEntitlementPoll(plus, load), {
      initialProps: { plus: false },
    });
    advance(4000);
    expect(load).toHaveBeenCalledTimes(2);
    rerender({ plus: true });
    expect(result.current).toBe("plus");
    advance(60_000);
    expect(load).toHaveBeenCalledTimes(2);
    expect(result.current).toBe("plus");
  });

  it("reads nothing when Plus is there from the start", () => {
    const load = vi.fn();
    const { result } = renderHook(() => useEntitlementPoll(true, load));
    advance(60_000);
    expect(load).not.toHaveBeenCalled();
    expect(result.current).toBe("plus");
  });

  it("shows Plus if it lands after the limit", () => {
    const load = vi.fn();
    const { result, rerender } = renderHook(({ plus }) => useEntitlementPoll(plus, load), {
      initialProps: { plus: false },
    });
    advance(30_000);
    expect(result.current).toBe("timeout");
    rerender({ plus: true });
    expect(result.current).toBe("plus");
  });

  it("stops reading on unmount", () => {
    const load = vi.fn();
    const { unmount } = renderHook(() => useEntitlementPoll(false, load));
    advance(2000);
    expect(load).toHaveBeenCalledTimes(1);
    unmount();
    advance(60_000);
    expect(load).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });
});
