import { act, render, renderHook } from "@testing-library/react-native";
import { createRef } from "react";
import type { ComponentRef } from "react";
import { AccessibilityInfo, AppState, BackHandler, View } from "react-native";
import { focusScreenReader } from "./focusScreenReader";
import { useAnnounce } from "./useAnnounce";
import { useAppStateChange } from "./useAppStateChange";
import { useFocusWhen } from "./useFocusWhen";
import { useHardwareBack } from "./useHardwareBack";
import { useReduceMotion } from "./useReduceMotion";
import { useScreenReaderFocus } from "./useScreenReaderFocus";

jest.mock("./focusScreenReader", () => ({ focusScreenReader: jest.fn() }));

afterEach(() => {
  jest.clearAllMocks();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

const spyOnBack = () => {
  const remove = jest.fn();
  const heard: Array<Parameters<typeof BackHandler.addEventListener>[1]> = [];
  const add = jest.spyOn(BackHandler, "addEventListener").mockImplementation((_type, listener) => {
    heard.push(listener);
    return { remove };
  });
  return { add, heard, remove };
};

describe("useHardwareBack", () => {
  it("runs the latest action and keeps the app open", async () => {
    const back = spyOnBack();
    const ran: Array<string> = [];
    const { rerender } = await renderHook(
      ({ name }: { name: string }) => useHardwareBack(() => ran.push(name)),
      { initialProps: { name: "first" } },
    );
    await rerender({ name: "second" });
    expect(back.heard[0]?.({ type: "hardwareBackPress", timeStamp: 0 })).toBe(true);
    expect(ran).toEqual(["second"]);
    expect(back.add).toHaveBeenCalledTimes(1);
  });

  it("listens only while enabled", async () => {
    const back = spyOnBack();
    const { rerender } = await renderHook(
      ({ enabled }: { enabled: boolean }) => useHardwareBack(enabled ? jest.fn() : null),
      { initialProps: { enabled: false } },
    );
    expect(back.add).not.toHaveBeenCalled();
    await rerender({ enabled: true });
    expect(back.add).toHaveBeenCalledTimes(1);
    await rerender({ enabled: false });
    expect(back.remove).toHaveBeenCalledTimes(1);
  });
});

describe("useAppStateChange", () => {
  it("passes each state on while enabled, and lets go on leaving", async () => {
    const remove = jest.fn();
    const add = jest.spyOn(AppState, "addEventListener").mockReturnValue({ remove });
    const changed = jest.fn<void, [string, string]>();
    let name = "first";
    const { rerender, unmount } = await renderHook(
      ({ enabled }: { enabled: boolean }) => {
        const now = name;
        useAppStateChange((state) => changed(now, state), enabled);
      },
      { initialProps: { enabled: false } },
    );
    expect(add).not.toHaveBeenCalled();
    await rerender({ enabled: true });
    name = "second";
    await rerender({ enabled: true });
    add.mock.calls[0]?.[1]("background");
    expect(changed.mock.calls).toEqual([["second", "background"]]);
    await unmount();
    expect(remove).toHaveBeenCalledTimes(1);
  });
});

const listenForSpeech = () =>
  jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => undefined);

describe("useAnnounce", () => {
  it("says a text once when it appears or changes, and nothing for no text", async () => {
    const said = listenForSpeech();
    const { rerender } = await renderHook(
      ({ text }: { text: string | null }) => useAnnounce(text),
      {
        initialProps: { text: null },
      },
    );
    await rerender({ text: "Saved" });
    await rerender({ text: "Saved" });
    await rerender({ text: "" });
    await rerender({ text: "Removed" });
    expect(said.mock.calls).toEqual([["Saved"], ["Removed"]]);
  });

  it("waits when asked, and drops a text that is replaced while it waits", async () => {
    jest.useFakeTimers();
    const said = listenForSpeech();
    const { rerender } = await renderHook(
      ({ text }: { text: string }) => useAnnounce(text, { afterMs: 500 }),
      { initialProps: { text: "£1" } },
    );
    jest.advanceTimersByTime(499);
    await rerender({ text: "£12" });
    jest.advanceTimersByTime(499);
    expect(said).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(said.mock.calls).toEqual([["£12"]]);
  });
});

const line = createRef<ComponentRef<typeof View>>();

function FocusProbe({ signal }: { signal: number }) {
  useScreenReaderFocus(line, signal);
  return <View ref={line} />;
}

describe("useScreenReaderFocus", () => {
  it("moves the screen reader to the view for each new signal, not before the first", async () => {
    const { rerender } = await render(<FocusProbe signal={0} />);
    expect(focusScreenReader).not.toHaveBeenCalled();
    await rerender(<FocusProbe signal={1} />);
    await rerender(<FocusProbe signal={1} />);
    expect(line.current).not.toBeNull();
    expect(jest.mocked(focusScreenReader).mock.calls).toEqual([[line.current]]);
    await rerender(<FocusProbe signal={2} />);
    expect(focusScreenReader).toHaveBeenCalledTimes(2);
  });
});

const phoneSays = (answer: Promise<boolean>) => {
  const heard: Array<(on: boolean) => void> = [];
  const remove = jest.fn();
  jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockReturnValue(answer);
  jest.spyOn(AccessibilityInfo, "addEventListener").mockImplementation((_type, listener) => {
    heard.push(listener);
    return { remove };
  });
  return { heard, remove };
};

describe("useReduceMotion", () => {
  it("follows the phone's setting, then each change to it", async () => {
    const { heard, remove } = phoneSays(Promise.resolve(true));
    const { result, unmount } = await renderHook(() => useReduceMotion());
    expect(result.current).toBe(true);
    await act(async () => {
      heard[0]?.(false);
    });
    expect(result.current).toBe(false);
    await unmount();
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it("keeps the value asked for when the phone cannot say", async () => {
    phoneSays(Promise.reject(new Error("no answer")));
    const { result } = await renderHook(() => useReduceMotion({ reduceUntilKnown: true }));
    expect(result.current).toBe(true);
  });

  it("asks nothing while it is not enabled", async () => {
    const { heard } = phoneSays(Promise.resolve(true));
    const { result } = await renderHook(() => useReduceMotion({ enabled: false }));
    expect(result.current).toBe(false);
    expect(heard).toEqual([]);
  });
});

describe("useFocusWhen", () => {
  it("moves focus once each time its signal turns on", async () => {
    const focus = jest.fn();
    const target = { current: { focus } };
    const { rerender } = await renderHook(({ on }: { on: boolean }) => useFocusWhen(target, on), {
      initialProps: { on: false },
    });
    expect(focus).not.toHaveBeenCalled();
    await rerender({ on: true });
    await rerender({ on: true });
    expect(focus).toHaveBeenCalledTimes(1);
  });
});
