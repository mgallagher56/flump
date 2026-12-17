import { TOUR_AREA_COPY } from "@flump/api-contract";
import { act, render, screen } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { MotionProvider } from "../../theme/MotionProvider/MotionProvider";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { IntroPicture } from "./IntroPicture";
import { introPictureStates } from "./IntroPicture.states";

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

describe("IntroPicture", () => {
  it("draws the area's shared scene, hidden from screen readers, with its note as text", async () => {
    phoneReducesMotion(true);
    await draw(introPictureStates.pay);
    expect(screen.getByTestId("intro-picture-scene", HIDDEN)).toBeOnTheScreen();
    expect(screen.queryByTestId("intro-picture-scene")).toBeNull();
    expect(screen.getByText(TOUR_AREA_COPY.pay.tip)).toBeOnTheScreen();
    expect(screen.queryByTestId("intro-picture-toast", HIDDEN)).toBeNull();
  });

  it("shows a toast area's note as a toast, not under an arrow", async () => {
    phoneReducesMotion(true);
    await draw(introPictureStates.debt);
    expect(screen.getByTestId("intro-picture-toast")).toBeOnTheScreen();
    expect(screen.getByText(TOUR_AREA_COPY.debt.tip)).toBeOnTheScreen();
    expect(screen.queryByTestId("intro-picture-note", HIDDEN)).toBeNull();
  });

  it("shows the note's final frame at once under reduced motion", async () => {
    phoneReducesMotion(true);
    await draw(introPictureStates.pay);
    expect(opacityOf("intro-picture-note")).toBe(1);
  });

  it("moves the note in when the phone allows motion", async () => {
    phoneReducesMotion(false);
    await draw(introPictureStates.pay);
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
