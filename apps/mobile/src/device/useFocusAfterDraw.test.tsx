import { act, renderHook } from "@testing-library/react-native";
import { focusScreenReader } from "./focusScreenReader";
import { SCREEN_READER_SETTLE_MS, useFocusAfterDraw } from "./useFocusAfterDraw";

jest.mock("./focusScreenReader", () => ({ focusScreenReader: jest.fn() }));

const wait = (ms: number) => act(() => jest.advanceTimersByTime(ms));

describe("useFocusAfterDraw", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.mocked(focusScreenReader).mockClear();
  });
  afterEach(() => jest.useRealTimers());

  it("moves only once the screen reader has found its own new place, as TalkBack does when the pressed button goes", async () => {
    const { result } = await renderHook(() => useFocusAfterDraw());
    await act(() => result.current.focusTarget());
    await wait(SCREEN_READER_SETTLE_MS - 1);
    expect(focusScreenReader).not.toHaveBeenCalled();
    await wait(1);
    expect(focusScreenReader).toHaveBeenCalledTimes(1);
  });

  it("moves again each time it is asked", async () => {
    const { result } = await renderHook(() => useFocusAfterDraw());
    for (const _ of [1, 2]) {
      await act(() => result.current.focusTarget());
      await wait(SCREEN_READER_SETTLE_MS);
    }
    expect(focusScreenReader).toHaveBeenCalledTimes(2);
  });

  it("stays put when told to before it has moved", async () => {
    const { result } = await renderHook(() => useFocusAfterDraw());
    await act(() => result.current.focusTarget());
    await act(() => result.current.stayPut());
    await wait(SCREEN_READER_SETTLE_MS);
    expect(focusScreenReader).not.toHaveBeenCalled();
  });

  it("does not move at first, nor once the page has gone", async () => {
    const { result, unmount } = await renderHook(() => useFocusAfterDraw());
    await wait(SCREEN_READER_SETTLE_MS);
    await act(() => result.current.focusTarget());
    await unmount();
    await wait(SCREEN_READER_SETTLE_MS);
    expect(focusScreenReader).not.toHaveBeenCalled();
  });
});
