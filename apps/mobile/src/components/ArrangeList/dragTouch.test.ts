import type { Platform, View } from "react-native";
import type { DragTouch } from "./dragTouch";

const mockNativeView = jest.fn();
const mockModule = jest.fn<object | null, []>();
jest.mock("expo", () => ({
  requireNativeView: () => mockNativeView,
  requireOptionalNativeModule: () => mockModule(),
}));

/** The view the app picks as it starts, on this platform and build. */
function pickedOn(os: "android" | "ios", module: object | null) {
  mockModule.mockReturnValue(module);
  let picked: unknown;
  jest.isolateModules(() => {
    const native = jest.requireActual<{ Platform: typeof Platform; View: typeof View }>(
      "react-native",
    );
    native.Platform.OS = os;
    const made = jest.requireActual<{ DragTouch: typeof DragTouch }>("./dragTouch").DragTouch;
    picked = made === native.View ? "plain" : made;
  });
  return picked;
}

describe("DragTouch", () => {
  it("on Android it is the app's own view, which keeps the touch from the list", () => {
    expect(pickedOn("android", { hasDragTouch: true })).toBe(mockNativeView);
  });

  it("is a plain view on a build without it, and on iPhone, where the list waits its turn", () => {
    expect(pickedOn("android", {})).toBe("plain");
    expect(pickedOn("android", null)).toBe("plain");
    expect(pickedOn("ios", { hasDragTouch: true })).toBe("plain");
  });
});
