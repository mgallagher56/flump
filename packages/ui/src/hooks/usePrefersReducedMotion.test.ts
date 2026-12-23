import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { useMotionPreference as fromBarrel } from "./usePrefersReducedMotion";
import {
  isReducedMotion,
  useMotionPreference,
  usePrefersReducedMotion,
} from "./usePrefersReducedMotion";

/*
 * The motion choice lives in the same module as the reduced-motion hook. Every route already loads
 * that module (OrbGroup and Illustration use it), so a route that reads the choice (Settings'
 * Motion card, the check-in summary) adds no chunk of its own to the web app's first load.
 */

function mockMatchMedia(initial: boolean) {
  let matches = initial;
  const listeners = new Set<() => void>();
  const mql = {
    get matches() {
      return matches;
    },
    media: "(prefers-reduced-motion: reduce)",
    addEventListener: vi.fn((_: string, l: () => void) => listeners.add(l)),
    removeEventListener: vi.fn((_: string, l: () => void) => listeners.delete(l)),
  };
  Object.defineProperty(window, "matchMedia", { value: vi.fn(() => mql), configurable: true });
  return {
    set(value: boolean) {
      matches = value;
      for (const l of listeners) {
        l();
      }
    },
  };
}

beforeEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute("data-motion");
});

afterEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute("data-motion");
  Reflect.deleteProperty(window, "matchMedia");
});

describe("useMotionPreference", () => {
  it("is the reduced-motion module's own export, the one the package barrel gives", () => {
    expect(fromBarrel).toBe(useMotionPreference);
  });

  it("turns the choice on and off on <html> and in storage, and reduced motion follows", async () => {
    mockMatchMedia(false);
    const { result } = renderHook(() => ({
      motion: useMotionPreference(),
      reduced: usePrefersReducedMotion(),
    }));
    expect(result.current.motion.chosen).toBe(false);
    expect(result.current.reduced).toBe(false);

    // The attribute reaches the hooks through a MutationObserver, which reports asynchronously.
    await act(async () => result.current.motion.setChosen(true));
    expect(result.current.motion.chosen).toBe(true);
    expect(result.current.reduced).toBe(true);
    expect(document.documentElement.getAttribute("data-motion")).toBe("reduce");
    expect(localStorage.getItem("flump-motion")).toBe("reduce");

    await act(async () => result.current.motion.setChosen(false));
    expect(result.current.motion.chosen).toBe(false);
    expect(document.documentElement.getAttribute("data-motion")).toBeNull();
    expect(localStorage.getItem("flump-motion")).toBeNull();
  });

  it("reports the device setting apart from the choice, live", () => {
    const media = mockMatchMedia(false);
    const { result } = renderHook(() => useMotionPreference());
    expect(result.current.system).toBe(false);
    act(() => media.set(true));
    expect(result.current.system).toBe(true);
    expect(result.current.chosen).toBe(false);
  });
});

describe("reduced motion where a browser part is missing", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("allows motion on a server, which has no window or document", () => {
    vi.stubGlobal("window", undefined);
    vi.stubGlobal("document", undefined);
    expect(isReducedMotion()).toBe(false);
  });

  it("still reads the page's choice where changes to it cannot be watched", () => {
    vi.stubGlobal("MutationObserver", undefined);
    document.documentElement.setAttribute("data-motion", "reduce");
    const { result, unmount } = renderHook(() => usePrefersReducedMotion());
    expect(result.current).toBe(true);
    expect(unmount).not.toThrow();
  });

  it("stops watching the page's choice when the last reader goes", () => {
    let watching = 0;
    vi.stubGlobal(
      "MutationObserver",
      class {
        observe() {
          watching += 1;
        }
        disconnect() {
          watching -= 1;
        }
      },
    );
    const { unmount } = renderHook(() => usePrefersReducedMotion());
    expect(watching).toBe(1);
    unmount();
    expect(watching).toBe(0);
  });
});
