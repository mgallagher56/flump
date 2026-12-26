import { renderHook } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { onPlatform } from "../testing/platformOs";
import { useAnnounceOnIos } from "./announceOnIos";

describe("useAnnounceOnIos", () => {
  beforeEach(() => jest.clearAllMocks());

  it("announces text once on iOS, again when it changes, and never null", async () => {
    const announce = jest
      .spyOn(AccessibilityInfo, "announceForAccessibility")
      .mockImplementation(() => {});
    await onPlatform("ios", async () => {
      const { rerender } = await renderHook(
        (props: { text: string | null }) => useAnnounceOnIos(props.text),
        {
          initialProps: { text: null },
        },
      );
      expect(announce).not.toHaveBeenCalled();
      await rerender({ text: "One" });
      await rerender({ text: "One" });
      await rerender({ text: "Two" });
      await rerender({ text: null });
    });
    expect(announce.mock.calls).toEqual([["One"], ["Two"]]);
  });

  it.each([
    [false, [["Shared", { queue: true }]]],
    [true, []],
  ])("read to the end: %s, it repeats a message once at most", async (success, repeated) => {
    const heard: Array<(said: { announcement: string; success: boolean }) => void> = [];
    const finish = (announcement: string) => heard[0]?.({ announcement, success });
    jest.spyOn(AccessibilityInfo, "addEventListener").mockImplementation((_name, listener) => {
      heard.push(listener);
      return { remove: () => void heard.splice(0) };
    });
    jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => {});
    const again = jest
      .spyOn(AccessibilityInfo, "announceForAccessibilityWithOptions")
      .mockImplementation(() => {});
    await onPlatform("ios", async () => {
      await renderHook(() => useAnnounceOnIos("Shared", true));
    });
    finish("Something else");
    expect(again).not.toHaveBeenCalled();
    finish("Shared");
    finish("Shared");
    expect(again.mock.calls).toEqual(repeated);
    expect(heard).toEqual([]);
  });

  it("leaves Android to its live region", async () => {
    const announce = jest
      .spyOn(AccessibilityInfo, "announceForAccessibility")
      .mockImplementation(() => {});
    await onPlatform("android", async () => {
      await renderHook(() => useAnnounceOnIos("One"));
    });
    expect(announce).not.toHaveBeenCalled();
  });
});
