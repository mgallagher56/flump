import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { focusScreenReader } from "../../device/focusScreenReader";
import { SCREEN_READER_SETTLE_MS } from "../../navigation/useFocusAfterDraw";
import { fingerOn } from "../../testing/drag";
import { viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { ArrangeList } from "./ArrangeList";
import type { ArrangeListProps } from "./ArrangeList";
import { arrangeListStates as states } from "./ArrangeList.states";
import { dragPlace } from "./dragPlace";
import { edgeSpeed } from "./useRowDrag";

jest.mock("../../device/focusScreenReader", () => ({ focusScreenReader: jest.fn() }));

const HIDDEN = { includeHiddenElements: true } as const;
const list = (props: ArrangeListProps) => (
  <ThemeProvider scheme="light">
    <ArrangeList {...props} />
  </ThemeProvider>
);
/** How far each row is drawn from its own place. */
const carried = () =>
  ["savings", "billsAhead", "chart-pie"].map(
    (id) => viewStyle(screen.getByTestId(`arrange-${id}`).props.style).transform,
  );
const IN_PLACE = Array.from({ length: 3 }, () => [{ translateY: 0 }]);

/** Draws the list with each row 60 points tall and 8 apart. */
async function draw(props: ArrangeListProps) {
  await render(list(props));
  for (const [i, { key }] of props.items.entries()) {
    await fireEvent(screen.getByTestId(`arrange-${key.replace(":", "-")}`), "layout", {
      nativeEvent: { layout: { x: 0, y: i * 68, width: 340, height: 60 } },
    });
  }
}

describe("ArrangeList", () => {
  it("a row dragged past the next one's middle takes its place, and is saved once let go", async () => {
    const onMove = jest.fn();
    await draw({ ...states.mixed, onMove });
    const finger = fingerOn("arrange-savings-handle");
    expect(await finger.pull(0, 70)).toBe(true);
    expect(onMove).not.toHaveBeenCalled();
    await finger.letGo();
    expect(onMove.mock.calls).toEqual([["savings", 1]]);
  });

  it("one drag carries the last row to the top", async () => {
    const onMove = jest.fn();
    await draw({ ...states.mixed, onMove });
    const finger = fingerOn("arrange-chart-pie-handle");
    await finger.pull(0, -140);
    await finger.letGo();
    expect(onMove.mock.calls).toEqual([["chart:pie", 0]]);
  });

  it("a row let go near where it was goes back, and nothing is saved", async () => {
    const onMove = jest.fn();
    await draw({ ...states.mixed, onMove });
    const finger = fingerOn("arrange-savings-handle");
    await finger.pull(0, 20);
    await finger.letGo();
    expect(onMove).not.toHaveBeenCalled();
  });

  it("reads out each row's place, opens its choices, and takes it off", async () => {
    const onChoose = jest.fn();
    const onTakeOff = jest.fn();
    await draw({ ...states.mixed, onChoose, onTakeOff });
    await fireEvent.press(screen.getByRole("button", { name: "Bills ahead, 2 of 3" }));
    expect(onChoose).toHaveBeenCalledWith("billsAhead");
    await fireEvent.press(screen.getByRole("button", { name: "Take Pie off Home" }));
    expect(onTakeOff).toHaveBeenCalledWith("chart:pie");
    // The handle is for a finger: a screen reader has the same moves in the row's choices.
    expect(screen.queryByTestId("arrange-savings-handle")).toBeNull();
  });

  it("a chart that cannot be changed only shows its place", async () => {
    await draw(states.chartKept);
    expect(screen.queryByRole("button", { name: "Take Pie off Home" })).toBeNull();
    expect(screen.getByRole("button", { name: "Pie, 3 of 3" })).toBeDisabled();
    expect(screen.queryByTestId("arrange-chart-pie-handle", HIDDEN)).toBeNull();
    expect(screen.getByTestId("arrange-savings-handle", HIDDEN)).toBeOnTheScreen();
  });

  it("every row goes back to its place when a drop changes nothing", async () => {
    await draw(states.mixed);
    const finger = fingerOn("arrange-savings-handle");
    await finger.pull(0, 70);
    expect(carried()).not.toEqual(IN_PLACE);
    await finger.letGo();
    await screen.rerender(list({ ...states.mixed }));
    expect(carried()).toEqual(IN_PLACE);
  });

  it("a drag ends when the list changes under it, and the finger then moves nothing", async () => {
    const onMove = jest.fn();
    await draw({ ...states.mixed, onMove });
    const finger = fingerOn("arrange-savings-handle");
    await finger.pull(0, 70);
    await screen.rerender(
      list({ ...states.mixed, onMove, items: states.mixed.items.toReversed() }),
    );
    await finger.pull(0, 5);
    expect(carried()).toEqual(IN_PLACE);
    await finger.letGo();
    expect(onMove).not.toHaveBeenCalled();
  });

  it("moves a screen reader to the row that takes the place of one taken off", async () => {
    await draw(states.mixed);
    await fireEvent.press(screen.getByRole("button", { name: "Take Savings off Home" }));
    expect(focusScreenReader).not.toHaveBeenCalled();
    jest.useFakeTimers();
    await screen.rerender(list({ ...states.mixed, items: states.mixed.items.slice(1) }));
    await act(() => jest.advanceTimersByTime(SCREEN_READER_SETTLE_MS));
    jest.useRealTimers();
    expect(focusScreenReader).toHaveBeenCalledTimes(1);
    const [[row] = []] = jest.mocked(focusScreenReader).mock.calls;
    expect(row).toMatchObject({ props: { testID: "arrange-billsAhead-choose" } });
    // The row says it, as the move would cut an announcement short.
    const place = "Bills ahead, 1 of 2";
    const button = screen.getByRole("button", { name: `Savings is off Home. ${place}` });
    await fireEvent.press(button);
    expect(screen.getByRole("button", { name: place })).toBeOnTheScreen();
  });

  it("holds at 200% text", async () => {
    await expectHoldsAtDoubleText(<ArrangeList {...states.mixed} />);
  });
});

describe("dragPlace", () => {
  const rows = [
    { key: "a", y: 0, height: 60 },
    { key: "b", y: 68, height: 60 },
    { key: "c", y: 136, height: 120 },
  ];

  it.each([
    // b's middle is at 98: a's bottom edge, 60, passes it after 38.
    ["a", 38, 0],
    ["a", 39, 1],
    ["a", 500, 2],
    // a's middle is at 30: c's top edge, 136, is level with b's at -38 and a's at -106.
    ["c", -37, 2],
    ["c", -38, 1],
    ["c", -106, 0],
    ["b", 0, 1],
  ])("%s carried by %d takes place %d", (key, dy, place) => {
    expect(dragPlace(rows, key, dy)).toBe(place);
  });
});

describe("edgeSpeed", () => {
  const edges = { top: 100, bottom: 700 };

  it("scrolls only near the edges, fastest at the very edge, up as well as down", () => {
    expect(edgeSpeed(400, edges)).toBe(0);
    // 36 of the 72 points in is half of 12.
    expect(edgeSpeed(136, edges)).toBe(-6);
    expect(edgeSpeed(664, edges)).toBe(6);
    expect(edgeSpeed(0, edges)).toBe(-12);
    expect(edgeSpeed(900, edges)).toBe(12);
  });
});
