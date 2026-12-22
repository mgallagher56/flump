import { render, screen } from "@testing-library/react-native";
import { requireOptionalNativeModule } from "expo";
import { createRef } from "react";
import { AccessibilityInfo, findNodeHandle, Platform } from "react-native";
import { Text } from "../components/Text/Text";
import type { TextRef } from "../components/Text/Text";
import { ThemeProvider } from "../theme/ThemeProvider/ThemeProvider";
import { focusScreenReader } from "./focusScreenReader";

jest.mock("expo", () => ({ requireOptionalNativeModule: jest.fn() }));
// Where React Native's index reads `findNodeHandle` from: Jest's renderer gives a view no handle.
jest.mock("react-native/Libraries/ReactNative/RendererProxy", () => ({
  ...jest.requireActual<object>("react-native/Libraries/ReactNative/RendererProxy"),
  findNodeHandle: jest.fn(),
}));

const nativeFocus = jest.fn<Promise<void>, [number]>();
const event = jest.mocked(AccessibilityInfo.sendAccessibilityEvent);
let byTag: jest.SpyInstance;

/** A drawn view, whose node handle is `tag`. */
async function drawn(tag?: number) {
  const ref = createRef<TextRef>();
  await render(
    <ThemeProvider scheme="light">
      <Text textStyle="body.md" ref={ref}>
        Heading
      </Text>
    </ThemeProvider>,
  );
  jest.mocked(findNodeHandle).mockReturnValue(tag);
  expect(screen.getByText("Heading")).toBeOnTheScreen();
  return ref.current;
}

describe("focusScreenReader", () => {
  beforeEach(() => {
    event.mockClear();
    nativeFocus.mockReset().mockResolvedValue(undefined);
    byTag = jest.spyOn(AccessibilityInfo, "setAccessibilityFocus").mockImplementation(() => {});
    byTag.mockClear();
    jest.mocked(requireOptionalNativeModule).mockReturnValue({ focusScreenReader: nativeFocus });
  });
  afterEach(() => jest.restoreAllMocks());

  it("on Android the app's own module moves TalkBack, in place of React Native's event", async () => {
    jest.replaceProperty(Platform, "OS", "android");
    focusScreenReader(await drawn(42));
    expect(nativeFocus).toHaveBeenCalledTimes(1);
    expect(nativeFocus).toHaveBeenCalledWith(42);
    expect(byTag).not.toHaveBeenCalled();
    expect(event).not.toHaveBeenCalled();
  });

  it.each([
    ["no module", null],
    ["a module from an older build", {}],
  ])("on Android with %s, React Native's focus is sent", async (_name, module) => {
    jest.replaceProperty(Platform, "OS", "android");
    jest.mocked(requireOptionalNativeModule).mockReturnValue(module);
    focusScreenReader(await drawn(42));
    expect(byTag).toHaveBeenCalledWith(42);
  });

  it("falls back to React Native's focus when the module fails", async () => {
    jest.replaceProperty(Platform, "OS", "android");
    nativeFocus.mockRejectedValue(new Error("gone"));
    focusScreenReader(await drawn(42));
    await Promise.resolve();
    expect(byTag).toHaveBeenCalledWith(42);
  });

  it("on iOS React Native moves VoiceOver itself", async () => {
    focusScreenReader(await drawn(42));
    expect(byTag).toHaveBeenCalledWith(42);
    expect(nativeFocus).not.toHaveBeenCalled();
  });

  it("sends the event to a view with no node handle, and nothing to no view", async () => {
    const view = await drawn();
    focusScreenReader(view);
    expect(event).toHaveBeenCalledTimes(1);
    expect(event).toHaveBeenCalledWith(view, "focus");
    focusScreenReader(null);
    expect(event).toHaveBeenCalledTimes(1);
  });
});
