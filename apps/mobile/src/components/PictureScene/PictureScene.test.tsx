import { act, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { asElement, stringProp } from "../../testing/hostTree";
import { viewStyle } from "../../testing/styles";
import { ThemeProvider } from "../../theme/ThemeProvider";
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
beforeEach(() => {
  reduceTransparency = false;
  jest.spyOn(AccessibilityInfo, "isDarkerSystemColorsEnabled").mockResolvedValue(false);
  jest
    .spyOn(AccessibilityInfo, "isReduceTransparencyEnabled")
    .mockImplementation(() => Promise.resolve(reduceTransparency));
  jest.spyOn(AccessibilityInfo, "isHighTextContrastEnabled").mockResolvedValue(false);
});
afterEach(() => jest.restoreAllMocks());

async function draw(scheme: "light" | "dark" = "light") {
  await render(
    <ThemeProvider scheme={scheme}>
      <PictureScene scene="check-in-done" testID="s" />
    </ThemeProvider>,
  );
  // Let the phone's display settings answer.
  await act(async () => {});
}

const sourceOf = (testID: string) =>
  stringProp(asElement(screen.getByTestId(testID, HIDDEN).children[0]), "source");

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

  it.each(Object.entries(pictureSceneStates))("%s draws", async (_name, props) => {
    await render(
      <ThemeProvider scheme="light">
        <PictureScene {...props} />
      </ThemeProvider>,
    );
    expect(screen.getByTestId("picture-scene-picture", HIDDEN)).toBeTruthy();
  });
});
