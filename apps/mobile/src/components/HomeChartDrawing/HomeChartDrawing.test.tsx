import { HOME_CHART_TYPES, newHomeChart } from "@flump/api-contract";
import { selectHomeChart } from "@flump/finance-engine/home-charts";
import { exampleHomeCharts } from "@flump/finance-engine/home-charts-example";
import { dark, light } from "@flump/tokens/native";
import { homeChartScene } from "@repo/ui/home-charts";
import { fireEvent, render, screen, within } from "@testing-library/react-native";
import { Dimensions } from "react-native";
import { textStyle, viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { HomeChartDrawing } from "./HomeChartDrawing";
import { homeChartDrawingStates } from "./HomeChartDrawing.states";

const WIDTH = 320;
const data = exampleHomeCharts();

async function draw(type: string, scheme: "light" | "dark" = "light") {
  const props = homeChartDrawingStates[type];
  if (!props) {
    throw new Error(`no ${type}`);
  }
  await render(
    <ThemeProvider scheme={scheme}>
      <HomeChartDrawing {...props} />
    </ThemeProvider>,
  );
  await fireEvent(screen.getByTestId(type), "layout", {
    nativeEvent: { layout: { x: 0, y: 0, width: WIDTH, height: 0 } },
  });
}

/** Every word drawn: the drawing's own text and the text beside it. */
const drawnWords = () => JSON.stringify(screen.toJSON());

describe("HomeChartDrawing", () => {
  it.each(HOME_CHART_TYPES)("draws the %s chart's words at the phone's width", async (type) => {
    const scene = homeChartScene(selectHomeChart(newHomeChart(type, type), data), {
      width: WIDTH,
      textScale: Dimensions.get("window").fontScale,
    });
    await draw(type);
    const words = drawnWords();
    const expected = [
      ...(scene?.marks.flatMap((mark) => (mark.shape === "text" ? [mark.text] : [])) ?? []),
      ...(scene?.rows.flatMap(({ label, detail }) => [label, detail]) ?? []),
      ...(scene?.key.map(({ label }) => label) ?? []),
    ];
    expect(expected.length).toBeGreaterThan(0);
    for (const word of expected) {
      expect(words).toContain(word);
    }
  });

  it("draws nothing before its width is known", async () => {
    await render(
      <ThemeProvider scheme="light">
        <HomeChartDrawing
          figures={selectHomeChart(newHomeChart("pie", "pie"), data)}
          testID="pie"
        />
      </ThemeProvider>,
    );
    expect(screen.queryByTestId("pie-plot")).toBeNull();
  });

  it("takes its colours from the theme in light and dark", async () => {
    await draw("ownAndOwe");
    expect(light.colors["chart.series3"]).not.toBe(dark.colors["chart.series3"]);
    expect(drawnWords()).toContain(light.colors["chart.series3"]);
    await screen.unmount();
    await draw("ownAndOwe", "dark");
    expect(drawnWords()).toContain(dark.colors["chart.series3"]);
  });

  it.each([
    [1, "row"],
    [2, "column"],
  ])("at %d times text the amounts keep their width, in a %s with the name", async (scale, way) => {
    const usual = Dimensions.get("window");
    const window = jest.spyOn(Dimensions, "get").mockReturnValue({ ...usual, fontScale: scale });
    await draw("blocks");
    const row = screen.getByTestId("blocks-row-0");
    expect(viewStyle(row.props.style).flexDirection).toBe(way);
    expect(textStyle(within(row).getByText(/£/).props.style).flexShrink).toBe(0);
    window.mockRestore();
  });

  it("its list holds at 200% text", async () => {
    const props = homeChartDrawingStates.blocks;
    if (!props) {
      throw new Error("no blocks");
    }
    await expectHoldsAtDoubleText(<HomeChartDrawing {...props} />, {
      ready: async () => {
        await fireEvent(screen.getByTestId("blocks"), "layout", {
          nativeEvent: { layout: { x: 0, y: 0, width: WIDTH, height: 0 } },
        });
      },
    });
  });
});
