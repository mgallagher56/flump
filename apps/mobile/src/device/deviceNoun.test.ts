import { Dimensions, Platform } from "react-native";
import type { ScaledSize } from "react-native";
import { deviceNounFor, workOutDeviceNoun } from "./deviceNoun";

const ipadScreen = { width: 820, height: 1180 };
const iphoneScreen = { width: 393, height: 852 };

describe("deviceNounFor", () => {
  it("names an iPad by Platform.isPad, whatever its screen", () => {
    expect(deviceNounFor({ os: "ios", isPad: true, screen: ipadScreen })).toBe("iPad");
    expect(deviceNounFor({ os: "ios", isPad: true, screen: iphoneScreen })).toBe("iPad");
  });

  it("an iPhone is a phone, whatever its screen", () => {
    expect(deviceNounFor({ os: "ios", isPad: false, screen: iphoneScreen })).toBe("phone");
    expect(deviceNounFor({ os: "ios", isPad: false, screen: ipadScreen })).toBe("phone");
  });

  it.each([
    // The smallest side decides, either way up, as sw600dp does.
    [{ width: 600, height: 960 }, "device"],
    [{ width: 960, height: 600 }, "device"],
    [{ width: 800, height: 1280 }, "device"],
    [{ width: 599, height: 960 }, "phone"],
    [{ width: 960, height: 599 }, "phone"],
    // A phone held sideways: 915 wide, but its smallest side is 412.
    [{ width: 915, height: 412 }, "phone"],
  ] as const)("an Android screen %o is a %s", (screen, noun) => {
    expect(deviceNounFor({ os: "android", isPad: false, screen })).toBe(noun);
  });

  it("anything else reads as a phone", () => {
    expect(deviceNounFor({ os: "web", isPad: false, screen: ipadScreen })).toBe("phone");
  });
});

/** A device whose screen and window differ, as a Split View or split-screen window does. */
function sizes(
  screen: { width: number; height: number },
  window: { width: number; height: number },
) {
  jest.spyOn(Dimensions, "get").mockImplementation((dim): ScaledSize => ({
    ...(dim === "screen" ? screen : window),
    scale: 2,
    fontScale: 1,
  }));
}

/** Sets `Platform.isPad`, a getter in React Native's own module. */
function padIs(isPad: boolean) {
  Object.defineProperty(Platform, "isPad", { get: () => isPad, configurable: true });
}

describe("workOutDeviceNoun", () => {
  const padGetter = Object.getOwnPropertyDescriptor(Platform, "isPad");
  afterEach(() => {
    jest.restoreAllMocks();
    if (padGetter) {
      Object.defineProperty(Platform, "isPad", padGetter);
    }
  });

  it("on Android, reads the screen, not the window: a large screen in a narrow window is still a device", () => {
    jest.replaceProperty(Platform, "OS", "android");
    sizes({ width: 800, height: 1280 }, { width: 400, height: 1280 });
    expect(workOutDeviceNoun()).toBe("device");
    sizes({ width: 412, height: 915 }, { width: 412, height: 915 });
    expect(workOutDeviceNoun()).toBe("phone");
  });

  it("on iOS, reads Platform.isPad", () => {
    jest.replaceProperty(Platform, "OS", "ios");
    sizes({ width: 820, height: 1180 }, { width: 320, height: 1180 });
    padIs(true);
    expect(workOutDeviceNoun()).toBe("iPad");
    padIs(false);
    expect(workOutDeviceNoun()).toBe("phone");
  });
});
