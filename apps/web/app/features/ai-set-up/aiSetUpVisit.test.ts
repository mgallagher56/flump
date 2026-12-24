import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { AI_SET_UP_VISIT_KEY } from "~/utils/userStorage";
import { forgetAiSetUpVisit, updateAiSetUpVisit, useAiSetUpVisit } from "./aiSetUpVisit";

const ME = "user_1";
const NEW = { app: null, agreed: false, finishing: false };

describe("aiSetUpVisit", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    forgetAiSetUpVisit();
  });

  it("keeps what was picked for the visit, and tells the page at once", () => {
    const { result } = renderHook(() => useAiSetUpVisit(ME));
    expect(result.current).toEqual(NEW);
    act(() => updateAiSetUpVisit(ME, { app: "claude" }));
    act(() => updateAiSetUpVisit(ME, { agreed: true }));
    expect(result.current).toEqual({ app: "claude", agreed: true, finishing: false });
    act(() => forgetAiSetUpVisit());
    expect(result.current).toEqual(NEW);
    expect(window.sessionStorage.getItem(AI_SET_UP_VISIT_KEY)).toBeNull();
  });

  it("starts again from anything it cannot read", () => {
    for (const saved of ["{", "null", '{"userId":"user_1","app":4,"agreed":"yes"}']) {
      window.sessionStorage.setItem(AI_SET_UP_VISIT_KEY, saved);
      expect(renderHook(() => useAiSetUpVisit(ME)).result.current).toEqual(NEW);
    }
  });

  it("ignores the visit of anybody else who used this tab, and keeps none of it", () => {
    updateAiSetUpVisit(ME, { app: "claude", agreed: true, finishing: true });
    const { result } = renderHook(() => useAiSetUpVisit("user_2"));
    expect(result.current).toEqual(NEW);
    act(() => updateAiSetUpVisit("user_2", { app: "codex" }));
    expect(result.current).toEqual({ app: "codex", agreed: false, finishing: false });
    expect(renderHook(() => useAiSetUpVisit(ME)).result.current).toEqual(NEW);
  });

  it("works for the visit in a browser that keeps nothing", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    updateAiSetUpVisit(ME, { app: "claude" });
    expect(renderHook(() => useAiSetUpVisit(ME)).result.current?.app).toBe("claude");
  });
});
