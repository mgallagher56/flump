import { act, fireEvent, screen } from "@testing-library/react-native";
import { useState } from "react";
import { fingerOn } from "../../testing/drag";
import { phoneReducesMotion, renderInMotion, transformNow } from "../../testing/motion";
import { Text } from "../Text/Text";
import { SwipeRow } from "./SwipeRow";

const onUpdate = jest.fn();
const onEdit = jest.fn();

function Row({ startsOpen = false }: { startsOpen?: boolean }) {
  const [open, setOpen] = useState(startsOpen);
  return (
    <SwipeRow
      open={open}
      onOpenChange={setOpen}
      actions={[
        { id: "update", label: "Update balance", onPress: onUpdate },
        { id: "edit", label: "Edit", onPress: onEdit },
      ]}
      testID="swipe"
    >
      <Text>Easy access savings</Text>
    </SwipeRow>
  );
}

const slid = () => transformNow("swipe-track", "translateX");
const settle = () => act(async () => jest.advanceTimersByTime(300));
// Jest's window has text at 200%: two actions of 144 points each.
const OPEN = -288;

beforeEach(() => {
  jest.useFakeTimers();
  phoneReducesMotion(false);
});
afterEach(() => {
  jest.useRealTimers();
  jest.clearAllMocks();
});

describe("SwipeRow", () => {
  it("follows the finger, and settles open when let go past half way", async () => {
    await renderInMotion(<Row />);
    const finger = fingerOn("swipe-track");
    expect(await finger.pull(-100, 4)).toBe(true);
    expect(slid()).toBe(-100);
    await finger.pull(-60, 0);
    expect(slid()).toBe(-160);
    await finger.letGo();
    await settle();
    expect(slid()).toBe(OPEN);
  });

  it("settles back when let go before half way, unless it was a flick", async () => {
    await renderInMotion(<Row />);
    const short = fingerOn("swipe-track");
    await short.pull(-60, 0);
    await short.letGo();
    await settle();
    expect(slid()).toBeCloseTo(0);

    const quick = fingerOn("swipe-track");
    await quick.pull(-60, 0);
    await quick.flick();
    await settle();
    expect(slid()).toBe(OPEN);
  });

  it("leaves a scroll, a tap's wobble and a swipe to the right alone", async () => {
    await renderInMotion(<Row />);
    expect(await fingerOn("swipe-track").pull(-30, 40)).toBe(false);
    expect(await fingerOn("swipe-track").pull(-6, 0)).toBe(false);
    expect(await fingerOn("swipe-track").pull(80, 0)).toBe(false);
    expect(slid()).toBe(0);
  });

  it("an open row closes on a tap", async () => {
    await renderInMotion(<Row startsOpen />);
    await act(async () =>
      fireEvent.press(screen.getByTestId("swipe-close", { includeHiddenElements: true })),
    );
    await settle();
    expect(slid()).toBeCloseTo(0);
    expect(screen.queryByTestId("swipe-close", { includeHiddenElements: true })).toBeNull();
  });

  it("caught while it settles, it goes on from where it is", async () => {
    await renderInMotion(<Row />);
    const first = fingerOn("swipe-track");
    await first.pull(-120, 0);
    await first.letGo();
    await act(async () => jest.advanceTimersByTime(40));
    const caught = slid();
    expect(caught).toBeLessThan(0);
    await fingerOn("swipe-track").pull(-20, 0);
    expect(slid()).toBeCloseTo(caught - 20);
  });

  it("closed, its actions are no stop for a hardware keyboard", async () => {
    await renderInMotion(<Row />);
    const edit = screen.getByTestId("swipe-edit", { includeHiddenElements: true });
    expect(edit.props.focusable).toBe(false);
  });

  it("closes on a swipe back", async () => {
    await renderInMotion(<Row startsOpen />);
    expect(slid()).toBe(OPEN);
    const finger = fingerOn("swipe-track");
    await finger.pull(200, 0);
    await finger.letGo();
    await settle();
    expect(slid()).toBeCloseTo(0);
    expect(screen.queryByTestId("swipe-close", { includeHiddenElements: true })).toBeNull();
  });

  it("an action closes the row and does its work", async () => {
    await renderInMotion(<Row startsOpen />);
    await act(async () => fireEvent.press(screen.getByTestId("swipe-edit")));
    await settle();
    expect(onEdit).toHaveBeenCalledTimes(1);
    expect(onUpdate).not.toHaveBeenCalled();
    expect(slid()).toBeCloseTo(0);
  });

  it("hides the actions from a screen reader until they show", async () => {
    await renderInMotion(<Row />);
    expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
  });

  it("settles at once with reduced motion", async () => {
    phoneReducesMotion(true);
    await renderInMotion(<Row />);
    const finger = fingerOn("swipe-track");
    await finger.pull(-200, 0);
    await finger.letGo();
    expect(slid()).toBe(OPEN);
  });
});
