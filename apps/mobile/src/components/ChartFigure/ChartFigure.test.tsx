import { light } from "@flump/tokens/native";
import { act, fireEvent, render, screen, within } from "@testing-library/react-native";
import { processColor } from "react-native";
import { textStyle, viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { ChartFigure } from "./ChartFigure";
import { chartFigureStates } from "./ChartFigure.states";

/** Draws the chart 212 points wide: 200 of plot inside the 6 point inset on each side. */
async function draw(props: Parameters<typeof ChartFigure>[0], width = 212, textScale = 1.4) {
  await render(
    <ThemeProvider scheme="light" textScale={textScale}>
      <ChartFigure {...props} testID="c" />
    </ThemeProvider>,
  );
  await act(async () => {
    fireEvent(screen.getByTestId("c", { includeHiddenElements: true }), "layout", {
      nativeEvent: { layout: { width, height: 120 } },
    });
  });
}

/** The chart's drawn height. */
const rootHeight = () =>
  viewStyle(screen.getByTestId("c-drawing", { includeHiddenElements: true }).props.style).height;

const segment = (i: number) =>
  screen.getByTestId(`c-segment-${i}`, { includeHiddenElements: true }).props;

const dot = (id: string) => screen.queryByTestId(id, { includeHiddenElements: true });

const plotStyle = () =>
  viewStyle(screen.getByTestId("c-plot", { includeHiddenElements: true }).props.style);

const labelledLine = (...fractions: Array<number>) => ({
  title: "t",
  summary: "s",
  endLabel: "£0",
  points: fractions.map((fraction) => ({ fraction, carried: false })),
});

describe("ChartFigure", () => {
  it("draws its line in only where it is named, with the end figure there from the start", async () => {
    await draw({ ...chartFigureStates.falling, drawOnce: "sample" });
    expect(screen.getByTestId("c-draw", { includeHiddenElements: true })).toBeOnTheScreen();
    const window = within(screen.getByTestId("c-draw", { includeHiddenElements: true }));
    expect(window.queryByTestId("c-end-label", { includeHiddenElements: true })).toBeNull();
    await draw(chartFigureStates.falling);
    expect(screen.queryByTestId("c-draw", { includeHiddenElements: true })).toBeNull();
  });

  it("is one image to a screen reader, named by its title and summary as web's figure", async () => {
    await draw(chartFigureStates.falling);
    const root = screen.getByTestId("c");
    expect(root.props.accessible).toBe(true);
    expect(root.props.accessibilityRole).toBe("image");
    expect(root.props.accessibilityLabel).toBe(
      "Residential mortgage balance history. Down £3,300 since May 2026. The open dot is this month's saved balance, not yet recorded.",
    );
    // The drawing and its end label inside are not read on their own.
    const drawing = screen.getByTestId("c-plot", { includeHiddenElements: true });
    expect(drawing.props.accessibilityElementsHidden).toBe(true);
    expect(drawing.props.importantForAccessibility).toBe("no-hide-descendants");
  });

  it("labels the end point with its figure, as web's end label, in tabular figures", async () => {
    await draw(chartFigureStates.falling);
    const label = screen.getByTestId("c-end-label", { includeHiddenElements: true });
    expect(label).toHaveTextContent("£186,000");
    const style = textStyle(label.props.style);
    expect(style.fontVariant).toEqual(["tabular-nums"]);
  });

  it("places points evenly across and at the engine's heights, in the chart colour", async () => {
    await draw({
      title: "t",
      summary: "s",
      points: [
        { fraction: 0, carried: false },
        { fraction: 1, carried: false },
        { fraction: 0.5, carried: false },
      ],
    });
    // Plot 200 wide and 108 high (120 less two 6 point insets). Point 0: x 6, y 6 + 108 = 114.
    // Point 1: x 6 + 100 = 106, y 6. Point 2: x 206, y 6 + 54 = 60.
    expect([segment(0).x1, segment(0).y1, segment(0).x2, segment(0).y2]).toEqual([6, 114, 106, 6]);
    expect([segment(1).x2, segment(1).y2]).toEqual([206, 60]);
    // The native drawing holds the colour as a number.
    expect(segment(0).stroke.payload).toBe(processColor(light.colors["chart.primary"]));
  });

  it("dots the months with a check-in, on one solid line, when another month has none", async () => {
    await draw(chartFigureStates.withGap);
    // Months 0 and 1 were recorded, 2 carried, 3 the latest (its own dot).
    expect([0, 1, 2].map((i) => dot(`c-dot-${i}`) !== null)).toEqual([true, true, false]);
    expect(dot("c-segment-1")?.props.strokeDasharray).toBeUndefined();
    expect(dot("c-forecast")).toBeNull();
    expect(dot("c-latest")?.props.fill.payload).toBe(processColor(light.colors["chart.primary"]));
  });

  it("leaves the last dot open when its balance is not recorded yet", async () => {
    await draw(chartFigureStates.falling);
    expect(dot("c-latest")?.props.fill.payload).toBe(processColor(light.colors["surface.card"]));
    expect(dot("c-latest")?.props.stroke.payload).toBe(processColor(light.colors["chart.primary"]));
  });

  it("keeps the last dot's ring whole where the drawing's edge is rounded", async () => {
    await draw(labelledLine(1, 0));
    const { cx, r, strokeWidth } = dot("c-latest")?.props ?? {};
    // At x 206 of 212, 4.5 and half a ring of 2 reach 211.5.
    expect(Number(cx) + Number(r) + Number(strokeWidth) / 2).toBe(211.5);
  });

  it("draws a forecast as one dashed line, so its dashes never bunch, and nothing else dashed", async () => {
    await draw(chartFigureStates.growing);
    expect(dot("c-forecast")?.props.strokeDasharray).toEqual(["6", "4"]);
    expect(dot("c-segment-0")).toBeNull();
  });

  it("dots only the last month when every month was recorded", async () => {
    await draw(chartFigureStates.flat);
    expect(dot("c-dot-0")).toBeNull();
    expect(dot("c-latest")).not.toBeNull();
  });

  it("names the first and last month under the line, unread, as the summary says them", async () => {
    await draw(chartFigureStates.withGap);
    expect(screen.queryByText("Aug")).toBeNull();
    expect(screen.getByText("Aug", { includeHiddenElements: true })).toBeOnTheScreen();
    const last = screen.getByText("Nov", { includeHiddenElements: true });
    // Large text can put it on a row of its own, where it still sits at the line's end.
    expect(viewStyle(last.props.style).marginLeft).toBe("auto");
  });

  it("draws no line below two points", async () => {
    await draw({ title: "t", summary: "s", points: [{ fraction: 0.5, carried: false }] });
    expect(screen.queryByTestId("c-segment-0", { includeHiddenElements: true })).toBeNull();
  });

  it.each([
    // 0.3 of the width, from 120 to 200: 350 x 0.3 = 105 is held at 120, 400 x 0.3 is 120 exactly,
    // 557 x 0.3 = 167.1 and 800 x 0.3 = 240 is held at 200.
    [350, 120],
    [400, 120],
    [557, 167],
    [800, 200],
  ])("at %i wide it is %i high", async (width, height) => {
    await draw(chartFigureStates.falling, width);
    expect(rootHeight()).toBe(height);
  });

  it("places the points in a taller plot", async () => {
    const points = [0, 1].map((fraction) => ({ fraction, carried: false }));
    await draw({ title: "t", summary: "s", points }, 600);
    // 600 wide: 180 high, a plot of 588 by 168 inside the 6 point insets, so y 6 + 168 = 174 to 6.
    expect([segment(0).x1, segment(0).y1, segment(0).x2, segment(0).y2]).toEqual([6, 174, 594, 6]);
  });

  // 212 wide at 1.4 times text. A label's 14 points draw at 19.6, so a character takes 12.74 and its
  // line 27.44. The end dot is at x 206 and the label keeps 6 points off the line. "£0" (25.48 wide)
  // starts at x 186.52.
  it.each([
    // The end is the highest point: 6 - 6 - 27.44.
    ["rises to its end: over the point", [0, 1], "£0", -27.44],
    // At x 186.52 the line is at 6 + 108 x 180.52 / 200 = 103.48, above the end at 114: 114 + 6.
    ["falls to its end: under the point", [1, 0], "£0", 120],
    ["is flat: over the point", [0.5, 0.5], "£0", 26.56],
    // Up to the top at x 106, then down to 60: under the end, 60 + 6.
    ["turns down at its end: under the point", [0, 1, 0.5], "£0", 66],
    // Nine characters are 114.66 wide, from x 97.34, so the label spans the low turn at x 106, y 114.
    // The end, at 60, is the highest point there: 60 - 6 - 27.44.
    ["comes up from a low turn under a long figure", [0.6, 0, 0.5], "~£429,000", 26.56],
    // The same upside down: under the end, 60 + 6.
    ["comes down from a high turn over a long figure", [0.4, 1, 0.5], "~£429,000", 66],
    // Points every 50, so the figure spans x 106 (y 6), x 156 (y 114) and the end at y 33: 27 from the
    // highest and 81 from the lowest, so over it, 6 - 6 - 27.44.
    ["ends between two turns, nearer the high one", [0.5, 0.5, 1, 0, 0.75], "~£429,000", -27.44],
    // The same upside down: under the low turn, 114 + 6.
    ["ends between two turns, nearer the low one", [0.5, 0.5, 0, 1, 0.25], "~£429,000", 120],
    // 33 months, the last at £0 (y 114) and the lowest: 114 + 6.
    [
      "falls to £0 in its last month",
      chartFigureStates.closed.points.map((p) => p.fraction),
      "£0",
      120,
    ],
  ] as const)("a line that %s", async (_name, fractions, endLabel, top) => {
    const points = fractions.map((fraction) => ({ fraction, carried: false }));
    await draw({ title: "t", summary: "s", endLabel, points });
    const style = viewStyle(
      screen.getByTestId("c-end", { includeHiddenElements: true }).props.style,
    );
    expect(style.top).toBeCloseTo(top, 1);
    expect(style.right).toBe(0);
    // Never read on its own: the chart's name says it.
    expect(screen.queryByTestId("c-end-label")).toBeNull();
  });

  it("makes room over or under the plot for a figure past its edge", async () => {
    await draw(labelledLine(0, 1));
    expect(plotStyle().marginTop).toBeCloseTo(27.44, 1);
    expect(plotStyle().marginBottom).toBe(0);
    // From 120 to 147.44, past the 120 of the plot.
    await draw(labelledLine(1, 0));
    expect(plotStyle().marginTop).toBe(0);
    expect(plotStyle().marginBottom).toBeCloseTo(27.44, 1);
  });

  it("drops the scale where its labels would take over the plot", async () => {
    const ticks = [
      { fraction: 0, label: "£1,000,000" },
      { fraction: 1, label: "£1,005,000" },
    ];
    // Ten characters at 12 x 2 x 0.65 = 156 and 8 clear: 164, over 0.4 of 280 (112), under 0.4 of 420.
    await draw({ ...chartFigureStates.withGap, ticks }, 280, 2);
    expect(dot("c-scale")).toBeNull();
    expect([segment(0).x1, segment(2).x2]).toEqual([6, 274]);
    await draw({ ...chartFigureStates.withGap, ticks }, 420, 2);
    expect(dot("c-scale")).not.toBeNull();
    // 420 - 164 = 256 of plot, less the 6 point inset.
    expect(segment(2).x2).toBe(250);
  });

  it("draws the line beside its value scale", async () => {
    await draw({
      title: "t",
      summary: "s",
      ticks: [
        { fraction: 0, label: "£0" },
        { fraction: 1, label: "£20k" },
      ],
      points: [
        { fraction: 0, carried: false },
        { fraction: 1, carried: false },
      ],
    });
    // "£20k" at 12 points x 1.4 x 0.65 x 4 characters = 43.68, so 44 and 8 clear: 52. The plot is
    // 212 - 52 = 160 wide, and the line runs to 160 - 6 = 154.
    expect([segment(0).x1, segment(0).x2]).toEqual([6, 154]);
    expect(screen.getByText("£20k", { includeHiddenElements: true })).toBeOnTheScreen();
  });

  it.each(Object.entries(chartFigureStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<ChartFigure {...props} />);
  });
});
