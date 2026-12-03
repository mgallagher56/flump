import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { useAmbientMotion } from "./useAmbientMotion";
import { REDUCE_MOTION_ATTRIBUTE } from "./usePrefersReducedMotion";

/*
 * The ambient drift (STYLE-GUIDE 11.1, UX-GUIDELINES M5 and AT1 as changed by G6) runs only while
 * all four hold: the device allows motion, the person has not paused it, the orbs are on screen and
 * the tab is showing. Each stop condition is tested on its own, both ways.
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
      for (const l of [...listeners]) {
        l();
      }
    },
  };
}

type IoCallback = (entries: Array<{ isIntersecting: boolean; target: Element }>) => void;

function mockIntersectionObserver() {
  const instances: Array<{
    callback: IoCallback;
    observed: Array<Element>;
    disconnected: boolean;
  }> = [];
  // Like a real observer, a new one reports the element's current state once it starts watching.
  let visible = false;
  class FakeObserver {
    readonly record: { callback: IoCallback; observed: Array<Element>; disconnected: boolean };
    constructor(callback: IoCallback) {
      this.record = { callback, observed: [], disconnected: false };
      instances.push(this.record);
    }
    observe(el: Element) {
      this.record.observed.push(el);
      this.record.callback([{ isIntersecting: visible, target: el }]);
    }
    unobserve() {}
    disconnect() {
      this.record.disconnected = true;
    }
    takeRecords() {
      return [];
    }
  }
  vi.stubGlobal("IntersectionObserver", FakeObserver);
  return {
    instances,
    show(next: boolean) {
      visible = next;
      for (const i of instances) {
        if (i.disconnected) {
          continue;
        }
        i.callback(i.observed.map((target) => ({ isIntersecting: next, target })));
      }
    },
  };
}

function setVisibility(state: "visible" | "hidden") {
  Object.defineProperty(document, "visibilityState", { value: state, configurable: true });
  document.dispatchEvent(new Event("visibilitychange"));
}

function renderWithElement() {
  const el = document.createElement("span");
  document.body.appendChild(el);
  const hook = renderHook(() => useAmbientMotion({ current: el }));
  return { el, ...hook };
}

describe("useAmbientMotion", () => {
  let io: ReturnType<typeof mockIntersectionObserver>;

  beforeEach(() => {
    io = mockIntersectionObserver();
    setVisibility("visible");
    document.documentElement.removeAttribute(REDUCE_MOTION_ATTRIBUTE);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    Reflect.deleteProperty(window, "matchMedia");
    document.documentElement.removeAttribute(REDUCE_MOTION_ATTRIBUTE);
    document.body.innerHTML = "";
  });

  it("is still until the orbs have been seen on screen", () => {
    mockMatchMedia(false);
    const { result } = renderWithElement();
    expect(result.current).toBe(false);
    act(() => io.show(true));
    expect(result.current).toBe(true);
  });

  it("stops when the orbs leave the screen and starts again when they return", () => {
    mockMatchMedia(false);
    const { result } = renderWithElement();
    act(() => io.show(true));
    act(() => io.show(false));
    expect(result.current).toBe(false);
    act(() => io.show(true));
    expect(result.current).toBe(true);
  });

  it("stops in a hidden tab and starts again when the tab shows", () => {
    mockMatchMedia(false);
    const { result } = renderWithElement();
    act(() => io.show(true));
    act(() => setVisibility("hidden"));
    expect(result.current).toBe(false);
    act(() => setVisibility("visible"));
    expect(result.current).toBe(true);
  });

  it("stays still while the device asks for reduced motion, and follows a live change", () => {
    const media = mockMatchMedia(true);
    const { result } = renderWithElement();
    act(() => io.show(true));
    expect(result.current).toBe(false);
    act(() => media.set(false));
    expect(result.current).toBe(true);
    act(() => media.set(true));
    expect(result.current).toBe(false);
  });

  it("stops at once when the person pauses motion on the page, and starts when they resume", async () => {
    mockMatchMedia(false);
    const { result } = renderWithElement();
    act(() => io.show(true));
    expect(result.current).toBe(true);
    await act(async () => {
      document.documentElement.setAttribute(REDUCE_MOTION_ATTRIBUTE, "reduce");
      await Promise.resolve();
    });
    expect(result.current).toBe(false);
    await act(async () => {
      document.documentElement.removeAttribute(REDUCE_MOTION_ATTRIBUTE);
      await Promise.resolve();
    });
    expect(result.current).toBe(true);
  });

  it("watches nothing while reduced motion holds, so a still page does no work", () => {
    mockMatchMedia(true);
    renderWithElement();
    expect(io.instances.filter((i) => !i.disconnected)).toHaveLength(0);
  });

  it("disconnects the observer and the tab listener on unmount", () => {
    mockMatchMedia(false);
    const remove = vi.spyOn(document, "removeEventListener");
    const { unmount } = renderWithElement();
    unmount();
    expect(io.instances.every((i) => i.disconnected)).toBe(true);
    expect(remove).toHaveBeenCalledWith("visibilitychange", expect.any(Function));
  });

  it("is still on the server and without an element", () => {
    mockMatchMedia(false);
    const { result } = renderHook(() => useAmbientMotion({ current: null }));
    act(() => io.show(true));
    expect(result.current).toBe(false);
  });
});
