/**
 * @jest-environment node
 */
import { requireOptionalNativeModule } from "expo";
import { createClipboard, createDeviceClipboard } from "./clipboard";

jest.mock("expo", () => ({ requireOptionalNativeModule: jest.fn() }));

describe("createClipboard", () => {
  it("copies text via expo-clipboard and returns true", async () => {
    const setStringAsync = jest.fn().mockResolvedValue(true);
    const writer = createClipboard({ setStringAsync });

    await expect(writer.copy("hello")).resolves.toBe(true);
    // The native call takes the text and its options; none set is plain text with no expiry.
    expect(setStringAsync).toHaveBeenCalledWith("hello", {});
  });

  it("returns false when the native clipboard module is absent", async () => {
    const writer = createClipboard(null);
    await expect(writer.copy("hello")).resolves.toBe(false);
  });

  it("returns false when writing to the clipboard rejects", async () => {
    const setStringAsync = jest.fn().mockRejectedValue(new Error("unavailable"));
    const writer = createClipboard({ setStringAsync });

    await expect(writer.copy("hello")).resolves.toBe(false);
  });
});

describe("createDeviceClipboard", () => {
  it("writes through ExpoClipboard's native module when the build carries it", async () => {
    const setStringAsync = jest.fn().mockResolvedValue(true);
    jest.mocked(requireOptionalNativeModule).mockReturnValue({ setStringAsync });

    await expect(createDeviceClipboard().copy("hello")).resolves.toBe(true);
    expect(requireOptionalNativeModule).toHaveBeenCalledWith("ExpoClipboard");
    expect(setStringAsync).toHaveBeenCalledWith("hello", {});
  });

  it("returns false without throwing when the build has no ExpoClipboard native module", async () => {
    jest.mocked(requireOptionalNativeModule).mockReturnValue(null);

    await expect(createDeviceClipboard().copy("hello")).resolves.toBe(false);
  });
});
