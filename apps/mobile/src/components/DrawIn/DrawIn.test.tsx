import { act, fireEvent, screen } from "@testing-library/react-native";
import { View } from "react-native";
import {
  animateOnJsDriver,
  phoneReducesMotion,
  renderInMotion,
  styleNow,
} from "../../testing/motion";
import { resetPlayed } from "../../theme/entrance";
import { DrawIn } from "./DrawIn";
import { drawInStates } from "./DrawIn.states";

beforeEach(() => {
  jest.useFakeTimers();
  resetPlayed();
  phoneReducesMotion(false);
  animateOnJsDriver();
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const drawing = <View testID="drawing" />;
const layOut = async () => {
  const box = screen.getByTestId("draw").parent;
  if (!box) {
    throw new Error("The drawing has no box around it.");
  }
  await act(async () =>
    fireEvent(box, "layout", { nativeEvent: { layout: { x: 0, y: 0, width: 200, height: 80 } } }),
  );
};

describe("DrawIn", () => {
  it("opens a line's window from the left, 200 points wide", async () => {
    await renderInMotion(
      <DrawIn {...drawInStates.line} testID="draw">
        {drawing}
      </DrawIn>,
    );
    await layOut();
    expect(styleNow("draw").transform).toEqual([{ translateX: -200 }]);
    await act(async () => jest.advanceTimersByTime(650));
    expect(styleNow("draw").transform).toEqual([{ translateX: 0 }]);
  });

  it("raises bars from the bottom, 80 points high", async () => {
    await renderInMotion(
      <DrawIn {...drawInStates.bars} testID="draw">
        {drawing}
      </DrawIn>,
    );
    await layOut();
    expect(styleNow("draw").transform).toEqual([{ translateY: 80 }]);
  });

  it("is complete at once with reduced motion", async () => {
    phoneReducesMotion(true);
    await renderInMotion(
      <DrawIn {...drawInStates.line} testID="draw">
        {drawing}
      </DrawIn>,
    );
    await layOut();
    expect(styleNow("draw").transform).toEqual([{ translateX: 0 }]);
  });

  it("without a name adds nothing around the drawing", async () => {
    await renderInMotion(
      <DrawIn from="left" testID="draw">
        {drawing}
      </DrawIn>,
    );
    expect(screen.getByTestId("drawing")).toBeOnTheScreen();
    expect(screen.queryByTestId("draw")).toBeNull();
  });
});
