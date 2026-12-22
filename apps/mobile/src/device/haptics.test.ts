import * as Haptics from "expo-haptics";
import { Platform } from "react-native";
import { problemHaptic, savedHaptic, selectionHaptic } from "./haptics";

beforeEach(() => jest.clearAllMocks());
afterEach(() => jest.restoreAllMocks());

describe("haptics", () => {
  it("uses the iPhone's own patterns on iOS", () => {
    savedHaptic();
    problemHaptic();
    selectionHaptic();
    expect(jest.mocked(Haptics.notificationAsync).mock.calls).toEqual([["success"], ["error"]]);
    expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);
    expect(Haptics.performAndroidHapticsAsync).not.toHaveBeenCalled();
  });

  it("uses the system's feedback constants on Android, which its touch feedback setting covers", () => {
    jest.replaceProperty(Platform, "OS", "android");
    jest.spyOn(Platform, "Version", "get").mockReturnValue(30);
    savedHaptic();
    problemHaptic();
    selectionHaptic();
    expect(jest.mocked(Haptics.performAndroidHapticsAsync).mock.calls).toEqual([
      [Haptics.AndroidHaptics.Confirm],
      [Haptics.AndroidHaptics.Reject],
      [Haptics.AndroidHaptics.Context_Click],
    ]);
    expect(Haptics.notificationAsync).not.toHaveBeenCalled();
  });

  it("before Android 11 a success and an error are the plain light tap, not nothing", () => {
    jest.replaceProperty(Platform, "OS", "android");
    jest.spyOn(Platform, "Version", "get").mockReturnValue(29);
    savedHaptic();
    problemHaptic();
    expect(jest.mocked(Haptics.performAndroidHapticsAsync).mock.calls).toEqual([
      [Haptics.AndroidHaptics.Context_Click],
      [Haptics.AndroidHaptics.Context_Click],
    ]);
  });

  it("handles the refusal of a phone without haptics", () => {
    const played = Promise.reject(new Error("unavailable"));
    const handled = jest.spyOn(played, "catch");
    jest.mocked(Haptics.notificationAsync).mockReturnValueOnce(played);
    savedHaptic();
    expect(handled).toHaveBeenCalledTimes(1);
  });
});
