import { act, renderHook } from "@testing-library/react";
import type { FC } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import { useHouseholdView } from "./useHouseholdView";

const Shared: FC = () => null;

describe("useHouseholdView", () => {
  it("asks for the file only when Household is first opened, and once", async () => {
    const load = vi.fn(async () => Shared);
    const { result } = renderHook(() => useHouseholdView(load));
    expect([result.current.mode, result.current.opening]).toEqual(["me", false]);
    expect(load).not.toHaveBeenCalled();
    act(() => {
      result.current.changeMode("household");
    });
    expect([result.current.mode, result.current.opening]).toEqual(["household", true]);
    await act(async () => undefined);
    expect(result.current.View).toBe(Shared);
    expect(result.current.opening).toBe(false);
    act(() => {
      result.current.changeMode("me");
    });
    act(() => {
      result.current.changeMode("household");
    });
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("says when the file did not come, and opens the view on a second try", async () => {
    const load = vi.fn(async () => Shared).mockRejectedValueOnce(new Error("offline"));
    const { result } = renderHook(() => useHouseholdView(load));
    await act(async () => {
      result.current.changeMode("household");
    });
    expect([result.current.failed, result.current.opening]).toEqual([true, false]);
    act(() => {
      result.current.retry();
    });
    expect([result.current.failed, result.current.opening]).toEqual([false, true]);
    await act(async () => undefined);
    expect(result.current.View).toBe(Shared);
  });

  it("stays on Me when the person goes back before the file is here", async () => {
    const { result } = renderHook(() => useHouseholdView(async () => Shared));
    act(() => {
      result.current.changeMode("household");
    });
    act(() => {
      result.current.changeMode("me");
    });
    await act(async () => undefined);
    expect([result.current.mode, result.current.opening]).toEqual(["me", false]);
  });
});
