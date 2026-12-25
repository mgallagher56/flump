import { act, screen } from "@testing-library/react-native";

const HIDDEN = { includeHiddenElements: true } as const;

interface Point {
  x: number;
  y: number;
}

/** A PanResponder's handler: the ones that ask whether to take the touch answer yes or no. */
const isListener = (value: unknown): value is (event: object) => boolean =>
  typeof value === "function";

/** A finger on the element with `testID`, as React Native's PanResponder is told of one. */
export function fingerOn(testID: string) {
  const at: Point = { x: 200, y: 200 };
  let time = 1000;
  const tell = (handler: string, to: Point, touching: boolean): boolean => {
    const listener: unknown = screen.getByTestId(testID, HIDDEN).props[handler];
    if (!isListener(listener)) {
      throw new Error(`${testID} has no ${handler}.`);
    }
    const from = { ...at };
    const before = time;
    time += 20;
    return listener({
      nativeEvent: { touches: touching ? [{}] : [] },
      touchHistory: {
        numberActiveTouches: touching ? 1 : 0,
        indexOfSingleActiveTouch: 0,
        mostRecentTimeStamp: time,
        touchBank: [
          {
            touchActive: true,
            startPageX: 200,
            startPageY: 200,
            previousPageX: from.x,
            previousPageY: from.y,
            previousTimeStamp: before,
            currentPageX: to.x,
            currentPageY: to.y,
            currentTimeStamp: time,
          },
        ],
      },
    });
  };
  let held = false;
  return {
    /** Puts the finger down and moves it by this much; false when the element leaves the touch alone. */
    pull: (dx: number, dy: number) =>
      act(async () => {
        const to = { x: at.x + dx, y: at.y + dy };
        if (!held) {
          tell("onStartShouldSetResponderCapture", at, true);
          tell("onMoveShouldSetResponderCapture", to, true);
          // A handle takes the finger as it lands; a page waits to see which way it goes.
          const takes =
            tell("onStartShouldSetResponder", at, true) ||
            tell("onMoveShouldSetResponder", to, true);
          if (!takes) {
            return false;
          }
          tell("onResponderGrant", at, true);
          held = true;
        }
        tell("onResponderMove", to, true);
        Object.assign(at, to);
        return true;
      }),
    /** Holds still, then lifts the finger, so the speed it is let go at is none. */
    letGo: () =>
      act(async () => {
        tell("onResponderMove", { ...at }, true);
        tell("onResponderRelease", { ...at }, false);
      }),
    /** Lifts the finger while it is still moving. */
    flick: () =>
      act(async () => {
        tell("onResponderRelease", { ...at }, false);
      }),
  };
}
