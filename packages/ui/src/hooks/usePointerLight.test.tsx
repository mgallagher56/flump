import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { usePointerLight } from "./usePointerLight";

interface MockQueries {
  fineHover: boolean;
  reduced: boolean;
}

function mockMedia(initial: MockQueries) {
  const state = { ...initial };
  const listeners = new Map<string, Set<() => void>>();
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    value: (query: string) => ({
      get matches() {
        if (query.includes("prefers-reduced-motion")) {
          return state.reduced;
        }
        if (query.includes("hover: hover") && query.includes("pointer: fine")) {
          return state.fineHover;
        }
        return false;
      },
      addEventListener: (_: string, fn: () => void) => {
        const set = listeners.get(query) ?? new Set();
        set.add(fn);
        listeners.set(query, set);
      },
      removeEventListener: (_: string, fn: () => void) => {
        listeners.get(query)?.delete(fn);
      },
    }),
  });
  const update = (next: Partial<MockQueries>) => {
    Object.assign(state, next);
    for (const set of listeners.values()) {
      for (const fn of set) {
        fn();
      }
    }
  };
  return Object.assign(update, {
    listenerCount: (query: string) => listeners.get(query)?.size ?? 0,
  });
}

function TestCard({ enabled = true }: { enabled?: boolean }) {
  const ref = usePointerLight<HTMLDivElement>({ enabled });
  return <div data-testid="card" ref={ref} />;
}

/** A card that sets no options. */
function Plain() {
  return <div data-testid="card" ref={usePointerLight<HTMLDivElement>()} />;
}

/** A DOMRect for a box at (left, top), so tests stub getBoundingClientRect without a cast. */
function rect(left: number, top: number, width: number, height: number): DOMRect {
  const r = {
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
    x: left,
    y: top,
  };
  return { ...r, toJSON: () => r };
}

const box = rect(100, 200, 200, 100);

function pointer(el: HTMLElement, type: "pointermove" | "pointerleave", init: PointerEventInit) {
  fireEvent(el, new PointerEvent(type, { bubbles: true, ...init }));
}

function setup(enabled = true) {
  render(<TestCard enabled={enabled} />);
  const card = screen.getByTestId("card");
  card.getBoundingClientRect = () => box;
  return card;
}

describe("usePointerLight", () => {
  beforeEach(() => {
    document.documentElement.removeAttribute("data-motion");
    vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame"] });
  });

  afterEach(() => {
    document.documentElement.removeAttribute("data-motion");
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("writes --light-x and --light-y once per animation frame with a passive listener for mouse and pen", () => {
    mockMedia({ fineHover: true, reduced: false });
    const addSpy = vi.spyOn(HTMLDivElement.prototype, "addEventListener");
    const card = setup();
    expect(addSpy).toHaveBeenCalledWith("pointermove", expect.any(Function), { passive: true });
    expect(addSpy).toHaveBeenCalledWith("pointerleave", expect.any(Function), { passive: true });

    const setSpy = vi.spyOn(card.style, "setProperty");
    // Two moves in the same frame coalesce to the last coordinates.
    pointer(card, "pointermove", { pointerType: "mouse", clientX: 150, clientY: 225 });
    pointer(card, "pointermove", { pointerType: "mouse", clientX: 250, clientY: 275 });
    expect(setSpy).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(16);
    });
    expect(setSpy).toHaveBeenCalledTimes(2);
    expect(card.style.getPropertyValue("--light-x")).toBe("75%");
    expect(card.style.getPropertyValue("--light-y")).toBe("75%");
    expect(card.dataset.pointerLit).toBe("true");

    // Pen also drives the light.
    pointer(card, "pointermove", { pointerType: "pen", clientX: 100, clientY: 200 });
    act(() => {
      vi.advanceTimersByTime(16);
    });
    expect(card.style.getPropertyValue("--light-x")).toBe("0%");
    expect(card.style.getPropertyValue("--light-y")).toBe("0%");

    // Leave clears the lit state and properties.
    pointer(card, "pointerleave", { pointerType: "mouse" });
    expect(card.dataset.pointerLit).toBeUndefined();
    expect(card.style.getPropertyValue("--light-x")).toBe("");
    expect(card.style.getPropertyValue("--light-y")).toBe("");
  });

  it("writes data-pointer-lit once per hover, clamps out-of-bounds coordinates, and ignores zero-sized boxes", () => {
    mockMedia({ fineHover: true, reduced: false });
    const card = setup();
    const observer = new MutationObserver(() => {});
    observer.observe(card, { attributes: true, attributeFilter: ["data-pointer-lit"] });

    // Frame 1 sets data-pointer-lit="true" and clamps negative coordinates to 0%.
    pointer(card, "pointermove", { pointerType: "mouse", clientX: 50, clientY: 150 });
    act(() => {
      vi.advanceTimersByTime(16);
    });
    expect(card.dataset.pointerLit).toBe("true");
    expect(card.style.getPropertyValue("--light-x")).toBe("0%");
    expect(card.style.getPropertyValue("--light-y")).toBe("0%");
    expect(observer.takeRecords()).toHaveLength(1);

    // Frame 2 updates --light-x/--light-y without rewriting data-pointer-lit; clamps > 100% to 100%.
    pointer(card, "pointermove", { pointerType: "mouse", clientX: 400, clientY: 400 });
    act(() => {
      vi.advanceTimersByTime(16);
    });
    expect(card.style.getPropertyValue("--light-x")).toBe("100%");
    expect(card.style.getPropertyValue("--light-y")).toBe("100%");
    expect(observer.takeRecords()).toHaveLength(0);

    // Zero-sized rect does not write light properties or set data-pointer-lit.
    pointer(card, "pointerleave", { pointerType: "mouse" });
    card.getBoundingClientRect = () => rect(0, 0, 0, 0);
    pointer(card, "pointermove", { pointerType: "mouse", clientX: 10, clientY: 10 });
    act(() => {
      vi.advanceTimersByTime(16);
    });
    expect(card.dataset.pointerLit).toBeUndefined();
    observer.disconnect();
  });

  it("attaches no listeners on touch or coarse pointers, and ignores touch events", () => {
    mockMedia({ fineHover: false, reduced: false });
    const addSpy = vi.spyOn(HTMLDivElement.prototype, "addEventListener");
    const card = setup();
    expect(addSpy).not.toHaveBeenCalledWith("pointermove", expect.any(Function), {
      passive: true,
    });
    expect(addSpy).not.toHaveBeenCalledWith("pointerleave", expect.any(Function), {
      passive: true,
    });
    pointer(card, "pointermove", { pointerType: "mouse", clientX: 200, clientY: 250 });
    act(() => {
      vi.advanceTimersByTime(16);
    });
    expect(card.dataset.pointerLit).toBeUndefined();

    // Even on a hybrid device with fineHover true, touch pointerType is ignored.
    addSpy.mockClear();
    mockMedia({ fineHover: true, reduced: false });
    const hybrid = render(<TestCard />);
    const el = hybrid.getAllByTestId("card")[1];
    if (el === undefined) {
      throw new Error("the hybrid card did not render");
    }
    el.getBoundingClientRect = () => box;
    pointer(el, "pointermove", { pointerType: "touch", clientX: 200, clientY: 250 });
    act(() => {
      vi.advanceTimersByTime(16);
    });
    expect(el.dataset.pointerLit).toBeUndefined();
  });

  it("attaches nothing under device prefers-reduced-motion or app Reduce motion choice", async () => {
    const updateMedia = mockMedia({ fineHover: true, reduced: true });
    const addSpy = vi.spyOn(HTMLDivElement.prototype, "addEventListener");
    const card = setup();
    expect(addSpy).not.toHaveBeenCalledWith("pointermove", expect.any(Function), {
      passive: true,
    });

    // Turn device reduced motion off: listeners attach and light tracks.
    act(() => updateMedia({ reduced: false }));
    expect(addSpy).toHaveBeenCalledWith("pointermove", expect.any(Function), { passive: true });
    pointer(card, "pointermove", { pointerType: "mouse", clientX: 200, clientY: 250 });
    act(() => {
      vi.advanceTimersByTime(16);
    });
    expect(card.dataset.pointerLit).toBe("true");

    // Turn app Reduce motion choice on: light clears immediately and stops tracking.
    await act(async () => {
      document.documentElement.setAttribute("data-motion", "reduce");
      await Promise.resolve();
    });
    expect(card.dataset.pointerLit).toBeUndefined();
    expect(card.style.getPropertyValue("--light-x")).toBe("");
    pointer(card, "pointermove", { pointerType: "mouse", clientX: 250, clientY: 250 });
    act(() => {
      vi.advanceTimersByTime(16);
    });
    expect(card.dataset.pointerLit).toBeUndefined();
  });

  it("attaches and detaches when pointer capability changes after mount, and cleans up the listener", () => {
    const updateMedia = mockMedia({ fineHover: false, reduced: false });
    const addElSpy = vi.spyOn(HTMLDivElement.prototype, "addEventListener");
    const removeElSpy = vi.spyOn(HTMLDivElement.prototype, "removeEventListener");
    const { unmount } = render(<TestCard />);
    const card = screen.getByTestId("card");
    card.getBoundingClientRect = () => box;
    expect(updateMedia.listenerCount("(hover: hover) and (pointer: fine)")).toBe(1);
    expect(addElSpy).not.toHaveBeenCalledWith("pointermove", expect.any(Function), {
      passive: true,
    });

    // Connecting a fine hovering pointer after mount attaches listeners and enables tracking.
    act(() => updateMedia({ fineHover: true }));
    expect(addElSpy).toHaveBeenCalledWith("pointermove", expect.any(Function), { passive: true });
    pointer(card, "pointermove", { pointerType: "mouse", clientX: 200, clientY: 250 });
    act(() => {
      vi.advanceTimersByTime(16);
    });
    expect(card.dataset.pointerLit).toBe("true");
    expect(card.style.getPropertyValue("--light-x")).toBe("50%");

    // Losing fine hovering pointer after mount detaches listeners and clears the light.
    act(() => updateMedia({ fineHover: false }));
    expect(removeElSpy).toHaveBeenCalledWith("pointermove", expect.any(Function));
    expect(removeElSpy).toHaveBeenCalledWith("pointerleave", expect.any(Function));
    expect(card.dataset.pointerLit).toBeUndefined();
    expect(card.style.getPropertyValue("--light-x")).toBe("");
    pointer(card, "pointermove", { pointerType: "mouse", clientX: 200, clientY: 250 });
    act(() => {
      vi.advanceTimersByTime(16);
    });
    expect(card.dataset.pointerLit).toBeUndefined();

    // Unmounting removes the media query change listener.
    unmount();
    expect(updateMedia.listenerCount("(hover: hover) and (pointer: fine)")).toBe(0);
  });

  it.each([
    ["no width", rect(100, 200, 0, 100)],
    ["no height", rect(100, 200, 200, 0)],
  ])("does not light a card with %s", (_name, flat) => {
    mockMedia({ fineHover: true, reduced: false });
    const card = setup();
    card.getBoundingClientRect = () => flat;
    pointer(card, "pointermove", { pointerType: "mouse", clientX: 150, clientY: 225 });
    act(() => {
      vi.advanceTimersByTime(16);
    });
    expect(card.dataset.pointerLit).toBeUndefined();
    expect(card.style.getPropertyValue("--light-x")).toBe("");
  });

  it("is on unless a card turns it off", () => {
    mockMedia({ fineHover: true, reduced: false });
    render(<Plain />);
    const card = screen.getByTestId("card");
    card.getBoundingClientRect = () => box;
    pointer(card, "pointermove", { pointerType: "mouse", clientX: 200, clientY: 250 });
    act(() => {
      vi.advanceTimersByTime(16);
    });
    expect(card.dataset.pointerLit).toBe("true");
  });

  it("leaves the card plain in a browser without media queries", () => {
    Object.defineProperty(window, "matchMedia", { configurable: true, value: undefined });
    const card = setup();
    pointer(card, "pointermove", { pointerType: "mouse", clientX: 200, clientY: 250 });
    act(() => {
      vi.advanceTimersByTime(16);
    });
    expect(card.dataset.pointerLit).toBeUndefined();
  });

  it("attaches nothing when disabled", () => {
    mockMedia({ fineHover: true, reduced: false });
    const addSpy = vi.spyOn(HTMLDivElement.prototype, "addEventListener");
    setup(false);
    expect(addSpy).not.toHaveBeenCalledWith("pointermove", expect.any(Function), {
      passive: true,
    });
  });
});
