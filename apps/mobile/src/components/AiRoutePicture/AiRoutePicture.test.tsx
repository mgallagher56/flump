import { fireEvent, render, screen } from "@testing-library/react-native";
import type { ComponentProps } from "react";
import { AccessibilityInfo, Dimensions } from "react-native";
import { viewStyle } from "../../testing/styles";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { AiRoutePicture } from "./AiRoutePicture";
import { aiRoutePictureStates as states } from "./AiRoutePicture.states";

const show = (props: ComponentProps<typeof AiRoutePicture>) =>
  render(
    <ThemeProvider scheme="light">
      <AiRoutePicture {...props} />
    </ThemeProvider>,
  );

const at = async (width: number, height: number) => {
  await show(states.claude);
  await fireEvent(await screen.findByTestId("ai-route-stage"), "layout", {
    nativeEvent: { layout: { x: 0, y: 0, width, height } },
  });
  return (["file", "app", "flump"] as const).map((stop) => {
    const {
      left,
      top,
      width: wide,
    } = viewStyle(screen.getByTestId(`ai-route-${stop}`).props.style);
    return { left: Number(left), top: Number(top), right: Number(left) + Number(wide) };
  });
};

describe("AiRoutePicture", () => {
  beforeEach(() => {
    jest.spyOn(AccessibilityInfo, "isDarkerSystemColorsEnabled").mockResolvedValue(false);
    jest
      .spyOn(Dimensions, "get")
      .mockReturnValue({ width: 390, height: 844, scale: 3, fontScale: 1 });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("sets the three stops in a row where there is little height", async () => {
    const [file, app, flump] = await at(340, 240);
    expect(app?.left).toBeGreaterThanOrEqual(file?.right ?? Number.NaN);
    expect(flump?.left).toBeGreaterThanOrEqual(app?.right ?? Number.NaN);
    expect(flump?.right).toBeLessThanOrEqual(340);
  });

  it("goes down the page where there is a lot", async () => {
    const [file, app, flump] = await at(549, 700);
    expect(app?.top).toBeGreaterThan(file?.top ?? Number.NaN);
    expect(flump?.top).toBeGreaterThan(app?.top ?? Number.NaN);
    expect(flump?.right).toBeLessThanOrEqual(549);
  });

  it("leaves room for words on two lines on a narrow phone with text just under 150%", async () => {
    jest
      .spyOn(Dimensions, "get")
      .mockReturnValue({ width: 320, height: 568, scale: 2, fontScale: 1.45 });
    await show(states.another);
    const stage = await screen.findByTestId("ai-route-stage");
    const layOut = (height: number) =>
      fireEvent(stage, "layout", { nativeEvent: { layout: { x: 0, y: 0, width: 288, height } } });
    await layOut(176);
    const height = Number(viewStyle(screen.getByTestId("ai-route-stage").props.style).minHeight);
    await layOut(height);
    const stop = screen.getByTestId("ai-route-app");
    const [art] = stop.children;
    const artHeight =
      typeof art === "object" ? Number(viewStyle(art.props.style).height) : Number.NaN;
    expect(artHeight).toBeGreaterThan(60);
    // Two lines of the name (19.6) and two of what it does (21), at 145%: 81.2 x 1.45 = 117.74.
    expect(height - Number(viewStyle(stop.props.style).top) - artHeight).toBeGreaterThanOrEqual(
      117.74,
    );
  });

  it("names the app at each stop", async () => {
    await show(states.another);
    await fireEvent(await screen.findByTestId("ai-route-stage"), "layout", {
      nativeEvent: { layout: { x: 0, y: 0, width: 340, height: 240 } },
    });
    expect(screen.getByText("Your AI app")).toBeOnTheScreen();
    expect(screen.getByText("Reads your file")).toBeOnTheScreen();
  });
});
