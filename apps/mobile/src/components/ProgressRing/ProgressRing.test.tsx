import { render, screen } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { ProgressRing } from "./ProgressRing";
import { progressRingStates } from "./ProgressRing.states";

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

  it.each(Object.entries(progressRingStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<ProgressRing {...props} />);
  });
});
