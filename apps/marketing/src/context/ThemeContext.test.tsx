import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { ThemeProvider, useThemeContext } from "./ThemeContext";

describe("ThemeContext", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it("returns default value when used outside provider", () => {
    const { result } = renderHook(() => useThemeContext());
    expect(result.current.theme).toBe("light");
  });

  it("initializes from localStorage if set to dark", () => {
    localStorage.setItem("flump-theme", "dark");
    const { result } = renderHook(() => useThemeContext(), {
      wrapper: ThemeProvider,
    });
    expect(result.current.theme).toBe("dark");
  });

  it("initializes from matchMedia if localStorage is empty", () => {
    const originalMatchMedia = window.matchMedia;
    window.matchMedia = (query: string) => ({
      matches: query.includes("dark"),
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    });

    const { result } = renderHook(() => useThemeContext(), {
      wrapper: ThemeProvider,
    });
    expect(result.current.theme).toBe("dark");

    window.matchMedia = originalMatchMedia;
  });

  it("allows setting theme directly", () => {
    const { result } = renderHook(() => useThemeContext(), {
      wrapper: ThemeProvider,
    });

    act(() => {
      result.current.setTheme("dark");
    });
    expect(result.current.theme).toBe("dark");
    expect(localStorage.getItem("flump-theme")).toBe("dark");

    act(() => {
      result.current.setTheme("light");
    });
    expect(result.current.theme).toBe("light");
  });

  it("renders the server default first, then syncs after mount (hydration safe)", () => {
    localStorage.setItem("flump-theme", "dark");
    const seen: Array<string> = [];
    renderHook(
      () => {
        const ctx = useThemeContext();
        seen.push(ctx.theme);
        return ctx;
      },
      { wrapper: ThemeProvider },
    );
    expect(seen[0]).toBe("light");
    expect(seen[seen.length - 1]).toBe("dark");
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
  });
});
