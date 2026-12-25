import { act, fireEvent, render, renderHook, screen } from "@testing-library/react-native";
import type { ComponentRef } from "react";
import { AccessibilityInfo, View } from "react-native";
import { focusScreenReader } from "../device/focusScreenReader";
import { ShowInPage } from "./showInPage";
import { SCREEN_READER_SETTLE_MS, useFocusAfterDraw } from "./useFocusAfterDraw";

jest.mock("../device/focusScreenReader", () => ({ focusScreenReader: jest.fn() }));

const wait = (ms: number) => act(() => jest.advanceTimersByTime(ms));

function Line({ alreadyShown }: { alreadyShown: boolean }) {
  const { target, focusTarget } = useFocusAfterDraw<ComponentRef<typeof View>>({ alreadyShown });
  return <View ref={target} testID="line" onTouchStart={focusTarget} />;
}

const askedToShow = async ({ alreadyShown = false } = {}) => {
  const show = jest.fn();
  await render(
    <ShowInPage.Provider value={show}>
      <Line alreadyShown={alreadyShown} />
    </ShowInPage.Provider>,
  );
  await fireEvent(screen.getByTestId("line"), "touchStart");
  return show;
};

const readerIs = (on: boolean) =>
  jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(on);

const forgetReader = async () => {
  readerIs(false);
  await renderHook(() => useFocusAfterDraw());
};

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

  describe("with the target scrolled out of view", () => {
    afterEach(forgetReader);

    it("brings it into view before the screen reader is sent there, which cannot reach it otherwise", async () => {
      readerIs(true);
      const show = await askedToShow();
      expect(show).toHaveBeenCalledTimes(1);
      expect(show.mock.calls[0]?.[0]).toHaveProperty("props.testID", "line");
      expect(focusScreenReader).not.toHaveBeenCalled();
      await wait(SCREEN_READER_SETTLE_MS);
      expect(focusScreenReader).toHaveBeenCalledTimes(1);
    });

    it("leaves the page where it is with no screen reader on", async () => {
      readerIs(false);
      expect(await askedToShow()).not.toHaveBeenCalled();
    });

    it("leaves the scroll to a target that is brought into view already", async () => {
      readerIs(true);
      expect(await askedToShow({ alreadyShown: true })).not.toHaveBeenCalled();
    });
  });
});
