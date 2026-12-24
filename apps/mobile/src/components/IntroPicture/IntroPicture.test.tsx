import { TOUR_AREA_COPY } from "@flump/copy/intro";
import { DOCUMENT_GRID_WIDTH, documentDefinitions } from "@repo/ui/illustration-data";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { TOUR_AREA_VISUAL } from "../../illustrations/introVisuals";
import { viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { MotionProvider } from "../../theme/MotionProvider/MotionProvider";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { IntroPicture } from "./IntroPicture";
import { introPictureStates } from "./IntroPicture.states";
import { arrowBox, DOCUMENT_MIN, panelLayout } from "./IntroPicture.styles";

const HIDDEN = { includeHiddenElements: true } as const;

/** The phone's Reduce Motion setting, as the motion hooks read it. */
const phoneReducesMotion = (on: boolean) =>
  jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(on);

const opacityOf = (testID: string) =>
  viewStyle(screen.getByTestId(testID, HIDDEN).props.style).opacity;

afterEach(() => jest.restoreAllMocks());

type State = (typeof introPictureStates)[keyof typeof introPictureStates];

const tree = (props: State | null) => (
  <ThemeProvider scheme="light">
    <MotionProvider>{props ? <IntroPicture {...props} /> : null}</MotionProvider>
  </ThemeProvider>
);

/** Draws the picture once the app's motion provider knows the phone's setting, as in the app. */
async function draw(props: State) {
  const view = await render(tree(null));
  await act(async () => {});
  await view.rerender(tree(props));
}

const scene = () => screen.getByTestId("intro-picture-scene", HIDDEN);

const laidOut = () =>
  fireEvent(screen.getByTestId("intro-picture"), "layout", {
    nativeEvent: { layout: { x: 0, y: 0, width: 565, height: 905 } },
  });

describe("IntroPicture", () => {
  it("draws the area's shared scene, hidden from screen readers, with its note as text", async () => {
    phoneReducesMotion(true);
    await draw(introPictureStates.pay);
    expect(screen.getByTestId("intro-picture-scene", HIDDEN)).toBeOnTheScreen();
    expect(screen.queryByTestId("intro-picture-scene")).toBeNull();
    expect(screen.getByText(TOUR_AREA_COPY.pay.tip)).toBeOnTheScreen();
  });

  it("shows no document until the panel's room is known, then draws it at its size", async () => {
    await draw(introPictureStates.pay);
    const shown = () => viewStyle(scene().parent?.props.style).opacity;
    expect(shown()).toBe(0);
    const smallest = viewStyle(scene().props.style);
    await laidOut();
    expect(shown()).toBeUndefined();
    expect(viewStyle(scene().props.style)).not.toEqual(smallest);
  });

  it("points an arrow only where the scene has a figure to point at", async () => {
    phoneReducesMotion(true);
    await draw(introPictureStates.pay);
    expect(screen.getByTestId("intro-picture-arrow", HIDDEN)).toBeOnTheScreen();
    await screen.unmount();
    await draw(introPictureStates.debt);
    expect(screen.getByText(TOUR_AREA_COPY.debt.tip)).toBeOnTheScreen();
    expect(screen.queryByTestId("intro-picture-arrow", HIDDEN)).toBeNull();
  });

  it("shows the note's final frame at once under reduced motion", async () => {
    phoneReducesMotion(true);
    await draw(introPictureStates.pay);
    await laidOut();
    expect(opacityOf("intro-picture-note")).toBe(1);
  });

  it("moves the note in when the phone allows motion", async () => {
    phoneReducesMotion(false);
    await draw(introPictureStates.pay);
    await laidOut();
    expect(opacityOf("intro-picture-note")).toBe(0);
  });

  it("draws one hidden stamp per tile and no note for a cluster of stamps", async () => {
    phoneReducesMotion(true);
    await draw(introPictureStates.switches);
    const cluster = screen.getByTestId("intro-picture", HIDDEN);
    expect(cluster.props.accessibilityElementsHidden).toBe(true);
    expect(cluster.children).toHaveLength(4);
    expect(screen.queryByTestId("intro-picture-note", HIDDEN)).toBeNull();
  });

  it("keeps the final frame when the phone's setting is still unknown as it opens", async () => {
    phoneReducesMotion(false);
    await render(tree(introPictureStates.pay));
    await laidOut();
    expect(opacityOf("intro-picture-note")).toBe(1);
  });

  // The stamps alone have no words to scale.
  it.each(Object.entries({ pay: introPictureStates.pay, debt: introPictureStates.debt }))(
    "%s holds at 200%% text",
    async (_name, props) => {
      await expectHoldsAtDoubleText(<IntroPicture {...props} />);
    },
  );
});

const AREAS = ["pay", "budget", "debt", "savings", "accounts"] as const;
const PANELS = [
  { width: 288, height: 320 },
  { width: 358, height: 509 },
  { width: 565, height: 905 },
  { width: 688, height: 480 },
] as const;

describe("panelLayout", () => {
  it.each(PANELS)("keeps each document whole and legible in a $width by $height panel", (room) => {
    for (const area of AREAS) {
      const { scene } = TOUR_AREA_VISUAL[area];
      const { documentWidth } = panelLayout(area, scene, room);
      const picture = documentDefinitions[scene];
      const scale = documentWidth / DOCUMENT_GRID_WIDTH;
      expect(documentWidth).toBeGreaterThanOrEqual(DOCUMENT_MIN);
      expect((picture.pieces.at(-1)?.width ?? 0) * scale).toBeLessThanOrEqual(room.width);
      expect(picture.height * scale).toBeLessThan(room.height);
    }
  });

  it("the picture grows with the phone, so a large one has no blank margin round a small picture", () => {
    const [, usual, tall] = PANELS.map(
      (room) => panelLayout("budget", "feature-budget", room).documentWidth,
    );
    expect(tall).toBeGreaterThan((usual ?? 0) * 1.5);
  });

  it("on a tall phone the orbs fill the room over each document, inside the panel", () => {
    const room = { width: 565, height: 905 };
    for (const area of AREAS) {
      const { orbs } = panelLayout(area, TOUR_AREA_VISUAL[area].scene, room);
      expect(Math.min(...orbs.map(({ size, y }) => y - size / 2))).toBeLessThan(room.height * 0.12);
      for (const { size, x, y } of orbs) {
        expect(x - size / 2).toBeGreaterThanOrEqual(0);
        expect(x + size / 2).toBeLessThanOrEqual(room.width);
        expect(y - size / 2).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it("on a very tall panel the smaller orbs rise into the room over the largest", () => {
    const room = { width: 565, height: 1040 };
    for (const area of AREAS) {
      const { orbs } = panelLayout(area, TOUR_AREA_VISUAL[area].scene, room);
      expect(Math.min(...orbs.map(({ size, y }) => y - size / 2))).toBeLessThan(room.height * 0.12);
    }
  });

  it("the arrow's head is at the figure the scene names", () => {
    const { focus } = documentDefinitions["feature-budget"];
    const box = arrowBox("feature-budget", 600);
    expect(box && box.left + 20).toBeCloseTo((focus?.x ?? 0) * 2);
    expect(box && box.top - 2).toBeCloseTo((focus?.y ?? 0) * 2);
  });
});
