import { act, renderHook } from "@testing-library/react-native";
import { AppState } from "react-native";
import type { AppStateStatus } from "react-native";
import { useToday } from "./useToday";

describe("useToday", () => {
  let change: ((state: AppStateStatus) => void) | undefined;
  beforeEach(() => {
    jest.spyOn(AppState, "addEventListener").mockImplementation((_event, listener) => {
      change = listener;
      return { remove: jest.fn() };
    });
  });
  afterEach(() => jest.restoreAllMocks());

  it("moves on when the app comes back on a later London day, and not within one", async () => {
    let clock = new Date("2026-11-30T09:00:00Z");
    const { result } = await renderHook(() => useToday(() => new Date(clock)));
    const first = result.current;
    clock = new Date("2026-11-30T20:00:00Z");
    await act(async () => change?.("active"));
    expect(result.current).toBe(first);
    clock = new Date("2026-12-01T08:00:00Z");
    await act(async () => change?.("background"));
    expect(result.current).toBe(first);
    await act(async () => change?.("active"));
    expect(result.current).toEqual(clock);
  });
});
