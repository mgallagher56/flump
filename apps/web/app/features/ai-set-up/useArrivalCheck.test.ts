import { fireEvent, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { ARRIVAL_CHECK_MS, useArrivalCheck } from "./useArrivalCheck";

describe("useArrivalCheck", () => {
  const check = vi.fn();
  let isInFront = true;

  beforeEach(() => {
    vi.useFakeTimers();
    check.mockReset();
    isInFront = true;
    vi.spyOn(document, "hasFocus").mockImplementation(() => isInFront);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("checks every 5 seconds while waiting, and stops on leaving", () => {
    const { unmount } = renderHook(() => useArrivalCheck(true, check));
    vi.advanceTimersByTime(ARRIVAL_CHECK_MS * 2);
    expect(check).toHaveBeenCalledTimes(2);
    unmount();
    vi.advanceTimersByTime(ARRIVAL_CHECK_MS * 2);
    fireEvent.focus(window);
    expect(check).toHaveBeenCalledTimes(2);
  });

  it("checks nothing behind another window, then at once on coming back", () => {
    renderHook(() => useArrivalCheck(true, check));
    isInFront = false;
    vi.advanceTimersByTime(ARRIVAL_CHECK_MS * 3);
    expect(check).not.toHaveBeenCalled();
    isInFront = true;
    fireEvent.focus(window);
    expect(check).toHaveBeenCalledTimes(1);
  });

  it("checks nothing offline or while nothing is awaited", () => {
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    const { unmount } = renderHook(() => useArrivalCheck(true, check));
    vi.advanceTimersByTime(ARRIVAL_CHECK_MS);
    unmount();
    online.mockReturnValue(true);
    renderHook(() => useArrivalCheck(false, check));
    vi.advanceTimersByTime(ARRIVAL_CHECK_MS);
    expect(check).not.toHaveBeenCalled();
  });
});
