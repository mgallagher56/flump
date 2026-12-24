import { act, render, renderHook, screen } from "@testing-library/react";
import { useRef } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { useEventListener } from "./useEventListener";
import { useFocusWhen } from "./useFocusWhen";
import { useHydratingRender } from "./useHydratingRender";
import { usePrefersReducedMotion } from "./usePrefersReducedMotion";

type Listener = () => void;

const ReducedMotionProbe = () => <span>{String(usePrefersReducedMotion())}</span>;

function mockMatchMedia(initial: boolean) {
  let matches = initial;
  const listeners = new Set<Listener>();
  const mql = {
    get matches() {
      return matches;
    },
    media: "(prefers-reduced-motion: reduce)",
    addEventListener: vi.fn((_: string, l: Listener) => listeners.add(l)),
    removeEventListener: vi.fn((_: string, l: Listener) => listeners.delete(l)),
  };
  const matchMedia = vi.fn(() => mql);
  vi.stubGlobal("matchMedia", matchMedia);
  Object.defineProperty(window, "matchMedia", { value: matchMedia, configurable: true });
  return {
    mql,
    set(value: boolean) {
      matches = value;
      for (const l of [...listeners]) {
        l();
      }
    },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  Reflect.deleteProperty(window, "matchMedia");
});

describe("usePrefersReducedMotion", () => {
  it("returns false when matchMedia is undefined (SSR-like)", () => {
    Reflect.deleteProperty(window, "matchMedia");
    vi.stubGlobal("matchMedia", undefined);
    const { result } = renderHook(() => usePrefersReducedMotion());
    expect(result.current).toBe(false);
  });

  it("reads the initial preference", () => {
    mockMatchMedia(true);
    expect(renderHook(() => usePrefersReducedMotion()).result.current).toBe(true);
  });

  it("updates on change events and unsubscribes on unmount", () => {
    const m = mockMatchMedia(false);
    const { result, unmount } = renderHook(() => usePrefersReducedMotion());
    expect(result.current).toBe(false);
    act(() => m.set(true));
    expect(result.current).toBe(true);
    act(() => m.set(false));
    expect(result.current).toBe(false);
    unmount();
    expect(m.mql.removeEventListener).toHaveBeenCalled();
  });
});

describe("usePrefersReducedMotion without matchMedia or on the server", () => {
  it("returns false when the window has no matchMedia at all", () => {
    Object.defineProperty(window, "matchMedia", { value: undefined, configurable: true });
    expect(renderHook(() => usePrefersReducedMotion()).result.current).toBe(false);
  });

  it("assumes motion is allowed in server HTML", () => {
    mockMatchMedia(true);
    expect(renderToString(<ReducedMotionProbe />)).toContain("false");
  });
});

describe("useHydratingRender", () => {
  it("is false for a component that mounts on the client", () => {
    expect(renderHook(() => useHydratingRender()).result.current).toBe(false);
  });
});

const FocusProbe = ({ signal }: { signal: unknown }) => {
  const target = useRef<HTMLButtonElement>(null);
  useFocusWhen(target, signal, { preventScroll: true });
  return (
    <button ref={target} type="button">
      Done
    </button>
  );
};

describe("useFocusWhen", () => {
  it("leaves focus alone until the signal is given, then moves it once for each new signal", () => {
    const { rerender } = render(<FocusProbe signal={0} />);
    const button = screen.getByRole("button");
    const focus = vi.spyOn(button, "focus");
    rerender(<FocusProbe signal={null} />);
    expect(focus).not.toHaveBeenCalled();
    rerender(<FocusProbe signal="Saved" />);
    rerender(<FocusProbe signal="Saved" />);
    expect(focus).toHaveBeenCalledTimes(1);
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    expect(document.activeElement).toBe(button);
    rerender(<FocusProbe signal="Removed" />);
    expect(focus).toHaveBeenCalledTimes(2);
  });
});

const press = () => document.dispatchEvent(new KeyboardEvent("keydown", { key: "a" }));

describe("useEventListener", () => {
  it("calls the latest handler while enabled, and stops when it is not or the page goes", () => {
    const heard: Array<string> = [];
    const { rerender, unmount } = renderHook(
      ({ name, enabled }) =>
        useEventListener("document", "keydown", (event) => heard.push(name + event.key), enabled),
      { initialProps: { name: "first ", enabled: true } },
    );
    press();
    rerender({ name: "second ", enabled: true });
    press();
    rerender({ name: "second ", enabled: false });
    press();
    expect(heard).toEqual(["first a", "second a"]);
    rerender({ name: "third ", enabled: true });
    unmount();
    press();
    expect(heard).toHaveLength(2);
  });

  it("listens to the window when asked, not the document", () => {
    const heard = vi.fn();
    renderHook(() => useEventListener("window", "beforeunload", heard));
    document.dispatchEvent(new Event("beforeunload"));
    expect(heard).not.toHaveBeenCalled();
    window.dispatchEvent(new Event("beforeunload"));
    expect(heard).toHaveBeenCalledTimes(1);
  });
});
