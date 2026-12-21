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
