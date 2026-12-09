/**
 * @jest-environment node
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { requireOptionalNativeModule } from "expo";
import { createClipboard, createDeviceClipboard, SENSITIVE_CLIPBOARD_TTL_MS } from "./clipboard";

jest.mock("expo", () => ({ requireOptionalNativeModule: jest.fn() }));

const fixedNow = () => 1_700_000_000_000;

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

  it("passes native sensitive options with a 2-minute expiry when sensitive is true", async () => {
    const setStringAsync = jest.fn().mockResolvedValue(true);
    const writer = createClipboard({ setStringAsync }, fixedNow);

    await expect(writer.copy("sample-secret", { sensitive: true })).resolves.toBe(true);
    expect(SENSITIVE_CLIPBOARD_TTL_MS).toBe(120_000);
    expect(setStringAsync).toHaveBeenCalledWith("sample-secret", {
      isSensitive: true,
      localOnly: true,
      expiresAt: 1_700_000_120_000,
    });
  });

  it("passes empty options when sensitive is false or omitted", async () => {
    const setStringAsync = jest.fn().mockResolvedValue(true);
    const writer = createClipboard({ setStringAsync });

    await expect(writer.copy("plain-one")).resolves.toBe(true);
    await expect(writer.copy("plain-two", { sensitive: false })).resolves.toBe(true);
    expect(setStringAsync).toHaveBeenNthCalledWith(1, "plain-one", {});
    expect(setStringAsync).toHaveBeenNthCalledWith(2, "plain-two", {});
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

  it("forwards sensitive options and clock through ExpoClipboard's native module", async () => {
    const setStringAsync = jest.fn().mockResolvedValue(true);
    jest.mocked(requireOptionalNativeModule).mockReturnValue({ setStringAsync });

    await expect(
      createDeviceClipboard(fixedNow).copy("sample-secret", { sensitive: true }),
    ).resolves.toBe(true);
    expect(setStringAsync).toHaveBeenCalledWith("sample-secret", {
      isSensitive: true,
      localOnly: true,
      expiresAt: 1_700_000_120_000,
    });
  });
});

describe("expo-clipboard native options contract", () => {
  const packageDir = dirname(require.resolve("expo-clipboard/package.json"));

  it("reads the native module named ExpoClipboard with flat top-level sensitive fields", () => {
    const js = readFileSync(join(packageDir, "build", "ExpoClipboard.js"), "utf8");
    const androidOptions = readFileSync(
      join(
        packageDir,
        "android",
        "src",
        "main",
        "java",
        "expo",
        "modules",
        "clipboard",
        "ClipboardOptions.kt",
      ),
      "utf8",
    );
    const iosOptions = readFileSync(join(packageDir, "ios", "ClipboardOptions.swift"), "utf8");
    const iosModule = readFileSync(join(packageDir, "ios", "ClipboardModule.swift"), "utf8");

    expect(js).toMatch(/requireNativeModule\(\s*['"]ExpoClipboard['"]\s*\)/);
    expect(androidOptions).toMatch(
      /class SetStringOptions[\s\S]*?@Field\s+var isSensitive:\s*Boolean/,
    );
    expect(iosOptions).toMatch(/struct SetStringOptions[\s\S]*?@Field\s+var localOnly:\s*Bool/);
    expect(iosOptions).toMatch(/struct SetStringOptions[\s\S]*?@Field\s+var expiresAt:\s*Double\?/);
    expect(iosModule).toContain("expiresAt / 1000");
  });
});
