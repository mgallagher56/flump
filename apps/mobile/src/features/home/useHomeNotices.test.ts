import { act, renderHook } from "@testing-library/react-native";
import { AppState } from "react-native";
import type { AppStateStatus } from "react-native";
import { NOTICE_WAIT_MS, useHomeNotices } from "./useHomeNotices";
import type { HomeNotice } from "./useHomeNotices";

const NOT = { features: false, apps: false, imports: false, checklist: false };
const show = (first: { ready: boolean; waiting: Record<HomeNotice, boolean> }) =>
  renderHook((props: typeof first) => useHomeNotices(props), { initialProps: first });
const after = (ms: number) => act(async () => jest.advanceTimersByTimeAsync(ms));

describe("useHomeNotices", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it.each(["features", "apps", "imports", "checklist"] as const)(
    "holds Home while %s is on its way, and never again once drawn",
    async (notice) => {
      const waiting = { ...NOT, [notice]: true };
      const { result, rerender } = await show({ ready: true, waiting });
      expect(result.current.hold).toBe(true);
      await rerender({ ready: true, waiting: NOT });
      expect(result.current.hold).toBe(false);
      await rerender({ ready: true, waiting });
      expect(result.current.hold).toBe(false);
      expect(result.current.missed.size).toBe(0);
    },
  );

  it("does not hold figures that are not ready themselves, nor start their wait", async () => {
    const waiting = { ...NOT, apps: true };
    const { result, rerender } = await show({ ready: false, waiting });
    expect(result.current.hold).toBe(false);
    await after(NOTICE_WAIT_MS);
    await rerender({ ready: true, waiting });
    expect(result.current.hold).toBe(true);
  });

  it("lets go after its limit, and misses only what had not answered until caught up", async () => {
    const { result, rerender } = await show({
      ready: true,
      waiting: { ...NOT, apps: true, imports: true },
    });
    await rerender({ ready: true, waiting: { ...NOT, apps: true } });
    await after(NOTICE_WAIT_MS - 1);
    expect(result.current.hold).toBe(true);
    await after(1);
    expect(result.current.hold).toBe(false);
    expect([...result.current.missed]).toEqual(["apps"]);
    await rerender({ ready: true, waiting: NOT });
    expect([...result.current.missed]).toEqual(["apps"]);
    await act(async () => result.current.catchUp());
    expect(result.current.missed.size).toBe(0);
  });

  it("shows what was missed when the app comes back", async () => {
    const listening = jest.spyOn(AppState, "addEventListener");
    const { result } = await show({ ready: true, waiting: { ...NOT, apps: true } });
    await after(NOTICE_WAIT_MS);
    const tell = (state: AppStateStatus) =>
      act(async () => {
        for (const [, listener] of listening.mock.calls) {
          listener(state);
        }
      });
    await tell("background");
    expect(result.current.missed.size).toBe(1);
    await tell("active");
    expect(result.current.missed.size).toBe(0);
  });
});
