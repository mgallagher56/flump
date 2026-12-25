import type { HomeChoicesChange } from "@flump/copy/homeActions";
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vite-plus/test";
import { useHomeChoices } from "./useHomeChoices";
import type { HomeChoices } from "./useHomeChoices";

const profile: HomeChoices = {
  dashboardWidgets: ["debt", "savings"],
  dashboardWidgetOrder: [],
  homeCharts: null,
  homeDefaultCharts: null,
  homeLayout: null,
};

describe("useHomeChoices", () => {
  it("makes up a save that failed with the next one", async () => {
    const onSave = vi
      .fn<(change: HomeChoicesChange) => Promise<void>>()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValue();
    const { result } = renderHook(() => useHomeChoices({ profile, onSave }));
    const homeLayout = [{ key: "debt" }];
    await act(async () => {
      await Promise.all([
        result.current.save({ dashboardWidgets: ["debt"] }),
        result.current.save({ homeLayout }),
      ]);
    });
    expect(onSave).toHaveBeenLastCalledWith({ dashboardWidgets: ["debt"], homeLayout });
    expect(result.current.hasFailed).toBe(false);
  });

  it("goes back to the saved page and says so when the last save failed", async () => {
    const onSave = vi
      .fn<(change: HomeChoicesChange) => Promise<void>>()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValue();
    const { result } = renderHook(() => useHomeChoices({ profile, onSave }));
    await act(async () => {
      await result.current.save({ dashboardWidgets: [] });
    });
    expect(result.current.choices.dashboardWidgets).toEqual(["debt", "savings"]);
    expect(result.current.hasFailed).toBe(true);
    await act(async () => {
      await result.current.save({ homeLayout: [] });
    });
    expect(onSave).toHaveBeenLastCalledWith({ homeLayout: [] });
  });
});
