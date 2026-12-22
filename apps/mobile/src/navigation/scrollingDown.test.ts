import { act, renderHook } from "@testing-library/react-native";
import { useScrollingDown } from "./scrollingDown";

describe("useScrollingDown", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("is down on the way down, and not once the page turns or holds still", async () => {
    const { result } = await renderHook(() => useScrollingDown());
    const report = (y: number) => act(async () => result.current.onScroll(y));
    await report(0);
    await report(40);
    expect(result.current.down).toBe(true);
    await report(20);
    expect(result.current.down).toBe(false);
    await report(60);
    expect(result.current.down).toBe(true);
    await act(async () => jest.advanceTimersByTime(300));
    expect(result.current.down).toBe(false);
  });

  it("starts from wherever the next page is, so opening one scrolled down is not a scroll", async () => {
    const { result } = await renderHook(() => useScrollingDown());
    await act(async () => result.current.onScroll(500));
    expect(result.current.down).toBe(false);
  });
});
