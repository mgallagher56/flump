import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { WebSignInState } from "./signInLimits";
import { useSignInWatch } from "./useSignInWatch";

const watches = vi.hoisted(
  () =>
    [] as Array<{
      endsAt: number;
      onWarning: (warning: "unused" | "longest" | null) => void;
      stay: () => void;
      stop: () => void;
    }>,
);
const kept = vi.hoisted(() => ({ heard: undefined as (() => void) | undefined }));
vi.mock("./signInWatch", () => ({
  hearWatchStart: (onHeard: () => void) => {
    kept.heard = onHeard;
    return () => {
      kept.heard = undefined;
    };
  },
  watchSignIn: (options: Pick<(typeof watches)[number], "endsAt" | "onWarning">) => {
    const watch = { ...options, stay: vi.fn(), stop: vi.fn() };
    watches.push(watch);
    return watch;
  },
}));

const forget = vi.fn();
const reload = vi.fn();
const does = { onEnd: forget, onNoLongerKept: reload };
const show = (signIn?: WebSignInState) =>
  renderHook((props: { signIn?: WebSignInState }) => useSignInWatch(props.signIn, does), {
    initialProps: { signIn },
  });

beforeEach(() => {
  watches.length = 0;
});

describe("useSignInWatch", () => {
  it("watches one sign-in for as long as the page is open, however often its data loads", () => {
    const { rerender, unmount } = show({ isKept: false, endsInMs: 5000 });
    rerender({ signIn: { isKept: false, endsInMs: 3000 } });
    expect(watches).toHaveLength(1);
    expect(watches[0].endsAt).toBeGreaterThan(Date.now());
    unmount();
    expect(watches[0].stop).toHaveBeenCalledTimes(1);
  });

  it("passes the warning on, and Stay signed in back", () => {
    const { result } = show({ isKept: false, endsInMs: 5000 });
    act(() => watches[0].onWarning("unused"));
    expect(result.current.warning).toBe("unused");
    result.current.stay();
    expect(watches[0].stay).toHaveBeenCalledTimes(1);
  });

  it("stops when the person keeps this browser signed in, and starts when they no longer do", () => {
    const { result, rerender } = show({ isKept: false, endsInMs: 5000 });
    act(() => watches[0].onWarning("unused"));
    rerender({ signIn: { isKept: true, endsInMs: 5000 } });
    expect(watches[0].stop).toHaveBeenCalledTimes(1);
    expect(result.current.warning).toBeNull();
    rerender({ signIn: { isKept: false, endsInMs: 5000 } });
    expect(watches).toHaveLength(2);
  });

  it("loads the page's data again when another tab is no longer kept signed in", () => {
    const { rerender } = show({ isKept: true, endsInMs: 5000 });
    kept.heard?.();
    expect(reload).toHaveBeenCalledTimes(1);
    rerender({ signIn: { isKept: false, endsInMs: 5000 } });
    expect(kept.heard).toBeUndefined();
  });

  it("watches nothing where no limit applies", () => {
    show();
    expect(watches).toHaveLength(0);
  });
});
