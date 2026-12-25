import { appColours } from "@flump/tokens/app-colours";
import { fireEvent, render, screen } from "@testing-library/react-native";
import * as SplashScreen from "expo-splash-screen";
import * as SystemUI from "expo-system-ui";
import { View } from "react-native";
import { holdSplashScreen, useRootCanvas, useSplashHandoff } from "./splashHandoff";
import { ColouredTheme, ThemeProvider } from "./ThemeProvider/ThemeProvider";

jest.mock("expo-splash-screen", () => ({
  preventAutoHideAsync: jest.fn(() => Promise.resolve(true)),
  hide: jest.fn(),
}));
jest.mock("expo-system-ui", () => ({ setBackgroundColorAsync: jest.fn(() => Promise.resolve()) }));

function Probe() {
  const onLayout = useSplashHandoff();
  useRootCanvas();
  return <View testID="root" onLayout={onLayout} />;
}

describe("splash hand-off", () => {
  beforeEach(() => jest.clearAllMocks());

  it("holds the splash screen", () => {
    holdSplashScreen();
    expect(SplashScreen.preventAutoHideAsync).toHaveBeenCalledTimes(1);
  });

  it("hides the splash once, on the root view's first layout", async () => {
    await render(
      <ThemeProvider scheme="light">
        <Probe />
      </ThemeProvider>,
    );
    expect(SplashScreen.hide).not.toHaveBeenCalled();
    // The layout callback, fired twice as a re-layout would.
    await fireEvent(screen.getByTestId("root"), "layout");
    await fireEvent(screen.getByTestId("root"), "layout");
    expect(SplashScreen.hide).toHaveBeenCalledTimes(1);
  });

  it.each([
    // The light and dark surface.canvas tokens, the splash backgrounds in app.config.ts.
    ["light", "#eef6f3"],
    ["dark", "#14171c"],
  ] as const)("paints the native root in the %s canvas", async (scheme, canvas) => {
    await render(
      <ThemeProvider scheme={scheme}>
        <Probe />
      </ThemeProvider>,
    );
    expect(SystemUI.setBackgroundColorAsync).toHaveBeenCalledWith(canvas);
  });

  it("paints it in the colour the person picked", async () => {
    await render(
      <ThemeProvider scheme="light">
        <ColouredTheme colour="sky">
          <Probe />
        </ColouredTheme>
      </ThemeProvider>,
    );
    expect(SystemUI.setBackgroundColorAsync).toHaveBeenLastCalledWith(appColours.sky.light.canvas);
  });
});
