import { light } from "@flump/tokens/native";
import { act, fireEvent, render, screen, within } from "@testing-library/react-native";
import { processColor } from "react-native";
import { stringProp } from "../../testing/hostTree";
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
    const drawing = screen.getByTestId("c-drawing", { includeHiddenElements: true });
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

  it("draws a forecast as one dashed line, so its dashes never bunch, and nothing else dashed", async () => {
    await draw({ ...chartFigureStates.growing, grow: false });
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
    expect(screen.getByText("Nov", { includeHiddenElements: true })).toBeOnTheScreen();
  });

  it("draws no line below two points", async () => {
    await draw({ title: "t", summary: "s", points: [{ fraction: 0.5, carried: false }] });
    expect(screen.queryByTestId("c-segment-0", { includeHiddenElements: true })).toBeNull();
  });

  describe("grow (a wide page's column, tablet plan piece 3)", () => {
    it.each([
      // A quarter of the width, from 120 to 200: 400 / 4 = 100 is held at 120, 479 / 4 = 119.75
      // too, 480 / 4 = 120 exactly, 640 / 4 = 160, 800 / 4 = 200 and 1000 / 4 = 250 is held at 200.
      [400, 120],
      [479, 120],
      [480, 120],
      [640, 160],
      [800, 200],
      [1000, 200],
    ])("at %i wide it is %i high", async (width, height) => {
      await draw({ ...chartFigureStates.falling, grow: true }, width);
      expect(rootHeight()).toBe(height);
    });

    it("without grow it keeps the phone's 120 at any width", async () => {
      await draw(chartFigureStates.falling, 1000);
      expect(rootHeight()).toBe(120);
    });

    it("places the points in the taller plot", async () => {
      await draw(
        {
          title: "t",
          summary: "s",
          grow: true,
          points: [
            { fraction: 0, carried: false },
            { fraction: 1, carried: false },
          ],
        },
        640,
      );
      // 640 wide: 160 high, a plot of 628 by 148 inside the 6 point insets. Point 0: x 6, y 6 + 148
      // = 154. Point 1: x 6 + 628 = 634, y 6.
      expect([segment(0).x1, segment(0).y1, segment(0).x2, segment(0).y2]).toEqual([
        6, 154, 634, 6,
      ]);
    });
  });

  it.each([
    ["ends low", 1.4, 0, true, ["c-drawing", "c-end-label"]],
    ["ends low", 1.5, 0, false, ["c-drawing", "c-end-label"]],
    ["ends high", 1.4, 1, true, ["c-drawing", "c-end-label"]],
    ["ends high", 1.5, 1, false, ["c-end-label", "c-drawing"]],
  ] as const)(
    "%s at %s times text: the end figure is over the plot, or on its own line by the end",
    async (_end, scale, fraction, over, order) => {
      const points = [
        { fraction: 1 - fraction, carried: false },
        { fraction, carried: false },
      ];
      await draw({ title: "t", summary: "s", endLabel: "~£429,000", points }, 212, scale);
      const all = { includeHiddenElements: true };
      const found = screen.getAllByTestId(/^c-(drawing|end-label)$/, all);
      expect(found.map((node) => stringProp(node, "testID"))).toEqual(order);
      const plot = within(screen.getByTestId("c-drawing", all));
      expect(plot.queryByTestId("c-end-label", all) !== null).toBe(over);
      // Never read on its own: the chart's name says it.
      expect(screen.queryByTestId("c-end-label")).toBeNull();
      expect(rootHeight()).toBe(120);
    },
  );

  // 212 wide at 1.4 times text: the label's 14 points draw at 19.6, so a character takes 12.74 and
  // its line 27.4. With the 6 points round a dot the top corner is 33.4 deep and, for "£0" (25.48 wide),
  // starts at 212 - 6 - 25.48 - 6 = 174.52 across.
  it.each([
    // 33 steps of 6.06: the last point but one is at x 199.9, y 6, in the top corner.
    ["falls from the top in its last month", chartFigureStates.closed.points, "£0", "below"],
    // The same upside down: at the bottom until its last month, so the figure goes above.
    [
      "rises from the bottom in its last month",
      chartFigureStates.closed.points.map((p) => ({ ...p, fraction: 1 - p.fraction })),
      "£0",
      "above",
    ],
    // Two points: at x 174.52 the line is at 6 + 108 * 0.843 = 97, clear of the corner.
    [
      "falls all the way across",
      [1, 0].map((fraction) => ({ fraction, carried: false })),
      "£0",
      "over",
    ],
    [
      "falls all the way across, 11 characters: from x 59.86, where it is at 35.1, just clear",
      [1, 0].map((fraction) => ({ fraction, carried: false })),
      "£12,345,678",
      "over",
    ],
    [
      "falls all the way across, 12 characters: from x 47.12, where it is at 28.2, in the corner",
      [1, 0].map((fraction) => ({ fraction, carried: false })),
      "£123,456,789",
      "below",
    ],
    // Upside down: at x 47.12 it is at 91.8, below the bottom corner's top edge at 120 - 33.4 = 86.6.
    [
      "rises all the way across, 12 characters",
      [0, 1].map((fraction) => ({ fraction, carried: false })),
      "£123,456,789",
      "above",
    ],
  ] as const)("a line that %s", async (_name, points, endLabel, where) => {
    await draw({ title: "t", summary: "s", endLabel, points });
    const all = { includeHiddenElements: true };
    const over =
      within(screen.getByTestId("c-drawing", all)).queryByTestId("c-end-label", all) !== null;
    const order = screen
      .getAllByTestId(/^c-(drawing|end-label)$/, all)
      .map((node) => stringProp(node, "testID"));
    expect(over ? "over" : order[0] === "c-drawing" ? "below" : "above").toBe(where);
  });

  it.each(Object.entries(chartFigureStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<ChartFigure {...props} />);
  });
});
