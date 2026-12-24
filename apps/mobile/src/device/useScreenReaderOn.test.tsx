import { act, renderHook } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { useScreenReaderOn } from "./useScreenReaderOn";

const answer = (on: boolean) =>
  jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(on);

describe("useScreenReaderOn", () => {
  it("starts from the phone's last answer, so nothing is drawn for no reader first", async () => {
    answer(true);
    const first = await renderHook(() => useScreenReaderOn());
    await act(async () => {});
    expect(first.result.current).toBe(true);

    const seen: Array<boolean> = [];
    await renderHook(() => {
      seen.push(useScreenReaderOn());
    });
    expect(seen[0]).toBe(true);

    answer(false);
    const later = await renderHook(() => useScreenReaderOn());
    await act(async () => {});
    expect(later.result.current).toBe(false);
  });
});
