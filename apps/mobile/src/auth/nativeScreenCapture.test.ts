import { Platform } from "react-native";
import { createNativeScreenCapture } from "./nativeScreenCapture";
import { createScreenCaptureGuard } from "./screenCaptureGuard";

const mockNative = {
  preventScreenCapture: jest.fn(async () => undefined),
  allowScreenCapture: jest.fn(async () => undefined),
};

// The one native module, as both the app's lookup and expo-screen-capture's own JS reach it.
jest.mock("expo", () => ({
  ...jest.requireActual<typeof import("expo")>("expo"),
  requireOptionalNativeModule: (name: string) => (name === "ExpoScreenCapture" ? mockNative : null),
  requireNativeModule: (name: string) => {
    if (name !== "ExpoScreenCapture") {
      throw new Error(`no native module ${name}`);
    }
    return mockNative;
  },
}));

function load(os: "android" | "ios" = "android") {
  jest.replaceProperty(Platform, "OS", os);
  return createNativeScreenCapture();
}

function loadAndroid() {
  const capture = load();
  if (!capture) {
    throw new Error("expected the Android screen capture");
  }
  return capture;
}

const flush = () =>
  new Promise<void>((resolve) => {
    setImmediate(resolve);
  });

describe("createNativeScreenCapture", () => {
  beforeEach(() => {
    mockNative.preventScreenCapture.mockClear();
    mockNative.allowScreenCapture.mockClear();
  });

  it("is absent on iOS", () => {
    expect(load("ios")).toBeUndefined();
  });

  it("reaches the native prevent on a second prevent while the block is already held", async () => {
    const capture = loadAndroid();
    await capture.prevent();
    await capture.prevent();
    expect(mockNative.preventScreenCapture).toHaveBeenCalledTimes(2);
  });

  it("lets the guard re-apply FLAG_SECURE on each return to the foreground", async () => {
    const guard = createScreenCaptureGuard(loadAndroid());
    guard.hold("appLock");
    await flush();
    guard.appStateChanged("active");
    await flush();
    expect(mockNative.preventScreenCapture).toHaveBeenCalledTimes(2);
    expect(mockNative.allowScreenCapture).not.toHaveBeenCalled();
  });

  it("allows once the last reason is released, after any number of re-applies", async () => {
    const guard = createScreenCaptureGuard(loadAndroid());
    guard.hold("appLock");
    await flush();
    guard.appStateChanged("active");
    await flush();
    guard.release("appLock");
    await flush();
    expect(mockNative.allowScreenCapture).toHaveBeenCalledTimes(1);
  });
});
