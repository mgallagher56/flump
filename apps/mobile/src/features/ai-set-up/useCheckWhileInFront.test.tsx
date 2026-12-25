import { act, renderHook } from "@testing-library/react-native";
import { AppState } from "react-native";
import type { AppStateStatus } from "react-native";
import { CHECK_EVERY_MS, useCheckWhileInFront } from "./useCheckWhileInFront";

const later = (ms: number) => act(async () => jest.advanceTimersByTimeAsync(ms));

describe("useCheckWhileInFront", () => {
  const listeners = new Set<(state: AppStateStatus) => void>();
  const turn = (state: AppStateStatus) =>
    act(async () => {
      for (const listener of listeners) {
        listener(state);
      }
      await jest.advanceTimersByTimeAsync(0);
    });

  beforeEach(() => {
    jest.useFakeTimers();
    listeners.clear();
    jest.spyOn(AppState, "addEventListener").mockImplementation((_type, listener) => {
      listeners.add(listener);
      return { remove: () => listeners.delete(listener) };
    });
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("checks at once, then every five seconds", async () => {
    const check = jest.fn(async () => undefined);
    await renderHook(() => useCheckWhileInFront(check, true));
    await later(0);
    expect(check).toHaveBeenCalledTimes(1);
    await later(CHECK_EVERY_MS * 2);
    expect(check).toHaveBeenCalledTimes(3);
  });

  it("stops while the app is away and checks at once on coming back", async () => {
    const check = jest.fn(async () => undefined);
    await renderHook(() => useCheckWhileInFront(check, true));
    await turn("background");
    const before = check.mock.calls.length;
    await later(CHECK_EVERY_MS * 4);
    expect(check).toHaveBeenCalledTimes(before);
    await turn("active");
    expect(check).toHaveBeenCalledTimes(before + 1);
  });

  it("waits for a slow answer, carries on after a failed one, and stops on leaving", async () => {
    const slow = Promise.withResolvers<null>();
    const check = jest.fn(async () => {
      await slow.promise;
    });
    const { unmount } = await renderHook(() => useCheckWhileInFront(check, true));
    await later(CHECK_EVERY_MS * 3);
    expect(check).toHaveBeenCalledTimes(1);
    slow.reject(new Error("down"));
    await later(CHECK_EVERY_MS);
    expect(check).toHaveBeenCalledTimes(2);
    await unmount();
    await later(CHECK_EVERY_MS * 3);
    expect(check).toHaveBeenCalledTimes(2);
    expect(listeners.size).toBe(0);
  });

  it("does nothing while it is off", async () => {
    const check = jest.fn(async () => undefined);
    await renderHook(() => useCheckWhileInFront(check, false));
    await later(CHECK_EVERY_MS * 2);
    expect(check).not.toHaveBeenCalled();
  });
});
