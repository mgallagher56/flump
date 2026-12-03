import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";

import { useScenarioState } from "./useScenarioState";

type Saved = { balance: number | null; rate: number | null; extra: number | null };
const saved: Saved = { balance: 180_000, rate: 4.5, extra: null };

describe("useScenarioState", () => {
  test("seeds from saved and leaves unknown inputs empty (no invented defaults)", () => {
    const { result } = renderHook(() => useScenarioState(saved));
    expect(result.current.values).toEqual({ balance: 180_000, rate: 4.5, extra: null });
    expect(result.current.isModified).toBe(false);
    expect(result.current.isEdited("balance")).toBe(false);
  });

  test("undefined saved inputs stay undefined", () => {
    const { result } = renderHook(() => useScenarioState<{ term?: number }>({ term: undefined }));
    expect(result.current.values.term).toBeUndefined();
  });

  test("set marks only the edited key and flags the scenario as modified", () => {
    const { result } = renderHook(() => useScenarioState(saved));
    act(() => result.current.set("rate", 5.2));
    expect(result.current.values.rate).toBe(5.2);
    expect(result.current.isEdited("rate")).toBe(true);
    expect(result.current.isEdited("balance")).toBe(false);
    expect(result.current.isModified).toBe(true);
  });

  test("setting a key back to its saved value clears the edited mark", () => {
    const { result } = renderHook(() => useScenarioState(saved));
    act(() => result.current.set("rate", 5.2));
    act(() => result.current.set("rate", 4.5));
    expect(result.current.isEdited("rate")).toBe(false);
    expect(result.current.isModified).toBe(false);
  });

  test("reset restores the saved figures", () => {
    const { result } = renderHook(() => useScenarioState(saved));
    act(() => {
      result.current.set("rate", 5.2);
      result.current.set("extra", 200);
    });
    act(() => result.current.reset());
    expect(result.current.values).toEqual(saved);
    expect(result.current.isModified).toBe(false);
  });

  test("unedited keys follow a revalidated saved value; edited keys are kept", () => {
    const { result, rerender } = renderHook(({ s }) => useScenarioState(s), {
      initialProps: { s: saved },
    });
    act(() => result.current.set("rate", 5.2));
    rerender({ s: { balance: 175_000, rate: 4.0, extra: null } });
    expect(result.current.values.balance).toBe(175_000);
    expect(result.current.values.rate).toBe(5.2);
    expect(result.current.isEdited("rate")).toBe(true);
    expect(result.current.isEdited("balance")).toBe(false);
  });

  test("an unknown saved input that becomes known is followed when unedited", () => {
    const { result, rerender } = renderHook(({ s }) => useScenarioState(s), {
      initialProps: { s: saved },
    });
    rerender({ s: { ...saved, extra: 50 } });
    expect(result.current.values.extra).toBe(50);
    expect(result.current.isModified).toBe(false);
  });

  test("a saved input added later is followed, even when the others are unchanged", () => {
    const { result, rerender } = renderHook(({ s }) => useScenarioState(s), {
      initialProps: { s: { balance: 180_000 } as Record<string, number> },
    });
    rerender({ s: { balance: 180_000, rate: 4.5 } });
    expect(result.current.values).toEqual({ balance: 180_000, rate: 4.5 });
  });

  test("an input set back to its saved value follows a later saved change", () => {
    const { result, rerender } = renderHook(({ s }) => useScenarioState(s), {
      initialProps: { s: saved },
    });
    act(() => result.current.set("rate", 5.2));
    act(() => result.current.set("rate", 4.5));
    rerender({ s: { ...saved, rate: 4.0 } });
    expect(result.current.values.rate).toBe(4.0);
    expect(result.current.isModified).toBe(false);
  });

  test("an edit that the saved value catches up with is no longer an edit", () => {
    const { result, rerender } = renderHook(({ s }) => useScenarioState(s), {
      initialProps: { s: saved },
    });
    act(() => result.current.set("rate", 5.2));
    rerender({ s: { ...saved, rate: 5.2 } });
    expect(result.current.values.rate).toBe(5.2);
    expect(result.current.isEdited("rate")).toBe(false);
    expect(result.current.isModified).toBe(false);
  });

  test("setting an unedited input to its saved value keeps the same values object", () => {
    const { result } = renderHook(() => useScenarioState(saved));
    const before = result.current.values;
    act(() => result.current.set("rate", 4.5));
    expect(result.current.values).toBe(before);
  });

  test("NaN is a distinct edit and -0 equals 0", () => {
    const { result } = renderHook(() => useScenarioState({ a: 0 as number | null, b: 5 }));
    act(() => result.current.set("a", -0));
    expect(result.current.isEdited("a")).toBe(false);
    expect(Object.is(result.current.values.a, 0)).toBe(true);
    act(() => result.current.set("b", Number.NaN));
    expect(result.current.isEdited("b")).toBe(true);
    act(() => result.current.set("b", 5));
    expect(result.current.isModified).toBe(false);
  });

  test("a structurally equal new saved keeps set, values and isModified stable", () => {
    const { result, rerender } = renderHook(({ s }) => useScenarioState(s), {
      initialProps: { s: { balance: 180_000, rate: 4.5 } },
    });
    act(() => result.current.set("rate", 5.2));
    const { set, values } = result.current;
    rerender({ s: { balance: 180_000, rate: 4.5 } });
    expect(result.current.set).toBe(set);
    expect(result.current.values).toBe(values);
    expect(result.current.isModified).toBe(true);
  });

  describe("no side effects", () => {
    beforeEach(() => {
      vi.stubGlobal("fetch", vi.fn());
    });
    afterEach(() => {
      vi.unstubAllGlobals();
      vi.restoreAllMocks();
    });

    test("never touches fetch, localStorage, sessionStorage or history", () => {
      const getItem = vi.spyOn(Storage.prototype, "getItem");
      const setItem = vi.spyOn(Storage.prototype, "setItem");
      const removeItem = vi.spyOn(Storage.prototype, "removeItem");
      const pushState = vi.spyOn(window.history, "pushState");
      const replaceState = vi.spyOn(window.history, "replaceState");

      const { result } = renderHook(() => useScenarioState(saved));
      act(() => result.current.set("extra", 200));
      act(() => result.current.reset());

      expect(globalThis.fetch).not.toHaveBeenCalled();
      expect(getItem).not.toHaveBeenCalled();
      expect(setItem).not.toHaveBeenCalled();
      expect(removeItem).not.toHaveBeenCalled();
      expect(pushState).not.toHaveBeenCalled();
      expect(replaceState).not.toHaveBeenCalled();
    });
  });
});
