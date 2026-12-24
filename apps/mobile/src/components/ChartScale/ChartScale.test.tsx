import { render, screen } from "@testing-library/react-native";
import { viewStyle } from "../../testing/styles";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { ChartScale } from "./ChartScale";
import type { ChartScaleProps } from "./ChartScale";
import { chartScaleStates } from "./ChartScale.states";

const hidden = { includeHiddenElements: true } as const;

const draw = (props: ChartScaleProps, textScale = 1.4) =>
  render(
    <ThemeProvider scheme="light" textScale={textScale}>
      <ChartScale {...props} testID="s" />
    </ThemeProvider>,
  );

const line = (label: string) =>
  viewStyle(screen.getByTestId(`s-line-${label}`, hidden).props.style);

describe("ChartScale", () => {
  it("puts each amount's line at its height, clear of the labels", async () => {
    await draw(chartScaleStates.thousands);
    // 108 points between the 6 point insets. £186k is on the bottom, 6 + 108 = 114; £188k is 0.5714
    // up, 6 + 0.4286 x 108 = 52.3.
    expect(line("£186k").top).toBeCloseTo(114);
    expect(line("£188k").top).toBeCloseTo(52.29, 1);
    // Five characters at 12 points x 0.65 x 1.4 times text = 54.6, so 55, and 8 clear.
    expect(line("£186k").left).toBe(63);
  });

  it("is never read out, as the chart's name and data say the figures", async () => {
    await draw(chartScaleStates.zero);
    expect(screen.queryByText("£0")).toBeNull();
    expect(screen.getByText("£0", hidden)).toBeOnTheScreen();
  });

  it("keeps only the lowest and highest amounts where the others would touch", async () => {
    // Ticks are 0.2857 x 108 = 30.9 points apart. A label is 16.8 high: 30.2 at 1.8 times text, and
    // 31.9 at 1.9.
    await draw(chartScaleStates.thousands, 1.8);
    expect(screen.getAllByText(/^£/, hidden)).toHaveLength(4);
    await draw(chartScaleStates.thousands, 1.9);
    expect(screen.getAllByText(/^£/, hidden).map((n) => String(n.props.children))).toEqual([
      "£186k",
      "£189k",
    ]);
  });
});
