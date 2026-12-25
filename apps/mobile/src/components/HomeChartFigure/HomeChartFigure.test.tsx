import { UNVERIFIED_LEAD } from "@flump/copy/calculators";
import { HOME_CHART_EMPTY, HOME_CHARTS, homeChartWords } from "@flump/copy/homeCharts";
import { render, screen, userEvent } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { HideAmountsContext } from "../../theme/hideAmounts";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { HomeChartFigure } from "./HomeChartFigure";
import type { HomeChartFigureProps } from "./HomeChartFigure";
import { homeChartFigureStates as states } from "./HomeChartFigure.states";

const draw = (props: HomeChartFigureProps, hidden = false) =>
  render(
    <ThemeProvider scheme="light">
      <HideAmountsContext.Provider value={{ hidden }}>
        <HomeChartFigure {...props} />
      </HideAmountsContext.Provider>
    </ThemeProvider>,
  );

const wordsOf = ({ chart, figures }: HomeChartFigureProps) => {
  const words = homeChartWords(chart, figures);
  if (!words) {
    throw new Error("nothing to draw");
  }
  return words;
};

describe("HomeChartFigure", () => {
  it("says what the chart shows, and lists every figure behind Show data", async () => {
    const words = wordsOf(states.chart);
    await draw(states.chart);
    expect(screen.getByRole("header", { name: words.title })).toBeOnTheScreen();
    expect(screen.getByText(words.note)).toBeOnTheScreen();
    await userEvent.setup().press(screen.getByRole("button", { name: "Show data" }));
    for (const { id } of words.table.rows) {
      expect(screen.getByTestId(`pie-table-row-${id}`)).toBeOnTheScreen();
    }
  });

  it("says that a tax chart is an unverified estimate", async () => {
    await draw(states.estimate);
    expect(screen.getByTestId("taxSteps-unverified")).toHaveTextContent(UNVERIFIED_LEAD);
  });

  it("as a table: eight rows, each figure named, and a button for the rest", async () => {
    const { table } = wordsOf(states.asTable);
    expect(table.rows.length).toBeGreaterThan(8);
    await draw(states.asTable);
    expect(screen.queryByTestId("line-drawing")).toBeNull();
    expect(screen.queryByTestId(`line-table-row-${table.rows[8]?.id}`)).toBeNull();
    const [month, first] = table.rows[0]?.cells ?? [];
    expect(screen.getByTestId(`line-table-row-${table.rows[0]?.id}`)).toHaveAccessibleName(
      new RegExp(`^${month?.text}, ${table.columns[1]?.label} ${first?.text}`),
    );
    await userEvent
      .setup()
      .press(screen.getByRole("button", { name: `Show all ${table.rows.length} rows` }));
    expect(screen.getByTestId(`line-table-row-${table.rows.at(-1)?.id}`)).toBeOnTheScreen();
  });

  it("says what is missing where there is nothing to draw", async () => {
    await draw(states.nothingCounted);
    expect(screen.getByText(HOME_CHART_EMPTY.leftOut)).toBeOnTheScreen();
  });

  it("with amounts hidden: draws nothing, and no amount is in the words or the title", async () => {
    await draw(states.chart, true);
    expect(screen.getByText(HOME_CHARTS.amountsHidden)).toBeOnTheScreen();
    expect(JSON.stringify(screen.toJSON())).not.toMatch(/£|\d%/);
  });

  it.each(Object.entries(states))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<HomeChartFigure {...props} />);
  });
});
