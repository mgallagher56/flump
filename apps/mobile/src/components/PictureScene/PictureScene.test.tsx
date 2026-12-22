import { act, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { asElement, hostElements, stringProp } from "../../testing/hostTree";
import {
  animateOnJsDriver,
  phoneReducesMotion,
  renderInMotion,
  styleNow,
} from "../../testing/motion";
import { viewStyle } from "../../testing/styles";
import { resetPlayed } from "../../theme/entrance";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { PictureScene } from "./PictureScene";
import { pictureSceneStates } from "./PictureScene.states";

jest.mock("../../../../../packages/ui/src/assets/orbs/teal-light.webp", () => "teal-light");
jest.mock("../../../../../packages/ui/src/assets/orbs/teal-dark.webp", () => "teal-dark");
jest.mock("../../../../../packages/ui/src/assets/orbs/sky-light.webp", () => "sky-light");
jest.mock("../../../../../packages/ui/src/assets/orbs/sky-dark.webp", () => "sky-dark");
jest.mock("../../../../../packages/ui/src/assets/orbs/violet-light.webp", () => "violet-light");
jest.mock("../../../../../packages/ui/src/assets/orbs/violet-dark.webp", () => "violet-dark");
jest.mock("../../../../../packages/ui/src/assets/orbs/rose-light.webp", () => "rose-light");
jest.mock("../../../../../packages/ui/src/assets/orbs/rose-dark.webp", () => "rose-dark");

const HIDDEN = { includeHiddenElements: true } as const;

let reduceTransparency = false;
let darkerColours = false;
beforeEach(() => {
  reduceTransparency = false;
  darkerColours = false;
  jest
    .spyOn(AccessibilityInfo, "isDarkerSystemColorsEnabled")
    .mockImplementation(() => Promise.resolve(darkerColours));
  jest
    .spyOn(AccessibilityInfo, "isReduceTransparencyEnabled")
    .mockImplementation(() => Promise.resolve(reduceTransparency));
  jest.spyOn(AccessibilityInfo, "isHighTextContrastEnabled").mockResolvedValue(false);
});
afterEach(() => jest.restoreAllMocks());

async function draw(
  scheme: "light" | "dark" = "light",
  scene: "check-in" | "check-in-done" = "check-in-done",
) {
  await render(
    <ThemeProvider scheme={scheme}>
      <PictureScene scene={scene} testID="s" />
    </ThemeProvider>,
  );
  // Let the phone's display settings answer.
  await act(async () => {});
}

const sourceOf = (testID: string) =>
  stringProp(asElement(screen.getByTestId(testID, HIDDEN).children[0]), "source");

/** The style of the orb picture inside an orb's disc. */
const inner = (testID: string) =>
  viewStyle(asElement(screen.getByTestId(testID, HIDDEN).children[0])?.props.style);

describe("PictureScene", () => {
  it("is decoration: hidden from screen readers and from touches", async () => {
    await draw();
    const scene = screen.getByTestId("s", HIDDEN);
    expect(scene.props.accessibilityElementsHidden).toBe(true);
    expect(scene.props.importantForAccessibility).toBe("no-hide-descendants");
    expect(scene.props.pointerEvents).toBe("none");
    expect(screen.queryByTestId("s")).toBeNull();
  });

  it("draws the small picture in a band at most 360 wide", async () => {
    await draw();
    expect(screen.getByTestId("s-picture", HIDDEN)).toBeTruthy();
    expect(viewStyle(screen.getByTestId("s", HIDDEN).props.style).maxWidth).toBe(360);
  });

  it("puts a quiet sky orb of 40 top left and a quiet violet one of 24 bottom right, as web", async () => {
    await draw("dark");
    const left = viewStyle(screen.getByTestId("s-orb-left", HIDDEN).props.style);
    const right = viewStyle(screen.getByTestId("s-orb-right", HIDDEN).props.style);
    // spacing 2 is 8 and spacing 3 is 12; quiet is web's 60%.
    expect(left).toMatchObject({ width: 40, height: 40, left: 8, top: 8, opacity: 0.6 });
    expect(right).toMatchObject({ width: 24, height: 24, right: 12, bottom: 8, opacity: 0.6 });
    expect(sourceOf("s-orb-left")).toBe("sky-dark");
    expect(sourceOf("s-orb-right")).toBe("violet-dark");
  });

  it("drops the orbs under Reduce transparency and keeps the picture", async () => {
    reduceTransparency = true;
    await draw();
    expect(screen.queryByTestId("s-orb-left", HIDDEN)).toBeNull();
    expect(screen.queryByTestId("s-orb-right", HIDDEN)).toBeNull();
    expect(screen.getByTestId("s-picture", HIDDEN)).toBeTruthy();
  });

  it("drops the orbs under iOS Increase contrast too", async () => {
    darkerColours = true;
    await draw();
    expect(screen.queryByTestId("s-orb-left", HIDDEN)).toBeNull();
    expect(screen.getByTestId("s-picture", HIDDEN)).toBeTruthy();
  });

  it("paints both orbs over the picture, as web's positioned orbs", async () => {
    await draw();
    const ids = hostElements()
      .map((node) => stringProp(node, "testID"))
      .filter((id) => id === "s-picture" || id === "s-orb-left" || id === "s-orb-right");
    expect(ids).toEqual(["s-picture", "s-orb-left", "s-orb-right"]);
  });

  it("draws each orb picture at 140% of its disc, centred", async () => {
    await draw();
    // 40 x 1.4 = 56, offset (40 - 56) / 2 = -8; 24 x 1.4 = 33.6, offset -4.8.
    expect(inner("s-orb-left")).toMatchObject({ width: 56, height: 56, left: -8, top: -8 });
    expect(inner("s-orb-right").width).toBeCloseTo(33.6);
    expect(inner("s-orb-right").height).toBeCloseTo(33.6);
    expect(inner("s-orb-right").left).toBeCloseTo(-4.8);
  });

  it("pads only the finished screen's scene, as web's summaryScene", async () => {
    await draw("light", "check-in");
    expect(viewStyle(screen.getByTestId("s", HIDDEN).props.style).paddingVertical).toBeUndefined();
    await draw("light", "check-in-done");
    // spacing 1 is 4.
    expect(viewStyle(screen.getByTestId("s", HIDDEN).props.style).paddingVertical).toBe(4);
  });

  it("settles the finished picture 10 points up into place, once, and leaves the orbs still", async () => {
    jest.useFakeTimers();
    resetPlayed();
    phoneReducesMotion(false);
    animateOnJsDriver();
    await renderInMotion(<PictureScene {...pictureSceneStates.finished} testID="s" />);
    expect(styleNow("s-settle")).toMatchObject({ opacity: 0, transform: [{ translateY: 10 }] });
    expect(styleNow("s-orb-left").transform).toBeUndefined();
    await act(async () => jest.advanceTimersByTime(950));
    expect(styleNow("s-settle")).toMatchObject({ opacity: 1, transform: [{ translateY: 0 }] });
    // Shown again on the same visit (a balance changed after finishing), it is simply there.
    await screen.unmount();
    await renderInMotion(<PictureScene {...pictureSceneStates.finished} testID="s" />);
    expect(styleNow("s-settle").opacity).toBe(1);
    jest.useRealTimers();
  });

  it("is in place from the start with reduced motion", async () => {
    phoneReducesMotion(true);
    await renderInMotion(<PictureScene {...pictureSceneStates.finished} testID="s" />);
    expect(styleNow("s-settle")).toMatchObject({ opacity: 1, transform: [{ translateY: 0 }] });
  });

  it.each(Object.entries(pictureSceneStates))("%s draws", async (_name, props) => {
    await render(
      <ThemeProvider scheme="light">
        <PictureScene {...props} />
      </ThemeProvider>,
    );
    expect(screen.getByTestId("picture-scene-picture", HIDDEN)).toBeTruthy();
  });
});
