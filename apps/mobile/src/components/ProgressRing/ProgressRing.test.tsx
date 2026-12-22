import { act, render, screen } from "@testing-library/react-native";
import { animateOnJsDriver, phoneReducesMotion, renderInMotion } from "../../testing/motion";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { ProgressRing } from "./ProgressRing";
import { progressRingStates } from "./ProgressRing.states";

const HIDDEN = { includeHiddenElements: true } as const;

/** The length of the ring left unfilled. */
const gap = () => Number(screen.getByTestId("ring-fill", HIDDEN).props.strokeDashoffset);

describe("ProgressRing", () => {
  it("is one progress bar with its name and web's spoken value; the count is drawn only", async () => {
    await render(
      <ThemeProvider scheme="light">
        <ProgressRing {...progressRingStates.some} testID="ring" />
      </ThemeProvider>,
    );
    const ring = screen.getByRole("progressbar", { name: "Setup progress" });
    expect(ring.props.accessibilityValue).toEqual({ min: 0, max: 5, now: 2, text: "2 of 5" });
    expect(ring.props.accessible).toBe(true);
    expect(screen.getByText("2/5")).toBeOnTheScreen();
  });

  it("keeps the value between 0 and the total", async () => {
    await render(
      <ThemeProvider scheme="light">
        <ProgressRing value={9} max={3} label="Setup progress" valueText="3 of 3" />
      </ThemeProvider>,
    );
    expect(screen.getByText("3/3")).toBeOnTheScreen();
    expect(screen.getByRole("progressbar").props.accessibilityValue.now).toBe(3);
  });

  it("fills to its new length when a step is done", async () => {
    jest.useFakeTimers();
    phoneReducesMotion(false);
    animateOnJsDriver();
    const { redraw } = await renderInMotion(
      <ProgressRing {...progressRingStates.none} testID="ring" />,
    );
    // Jest's window has text at 200%, so the radius is (80 - 8) / 2 = 36 and the ring's length
    // 72 pi = 226.19, none of it filled.
    expect(gap()).toBeCloseTo(226.19, 1);
    await redraw(<ProgressRing {...progressRingStates.some} testID="ring" />);
    expect(gap()).toBeCloseTo(226.19, 1);
    await act(async () => jest.advanceTimersByTime(400));
    // 2 of 5 filled leaves three fifths: 135.72.
    expect(gap()).toBeCloseTo(135.72, 1);
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it.each(Object.entries(progressRingStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<ProgressRing {...props} />);
  });
});
