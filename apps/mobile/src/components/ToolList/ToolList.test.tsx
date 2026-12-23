import { render, screen, userEvent, within } from "@testing-library/react-native";
import { Dimensions, StyleSheet } from "react-native";
import { stringProp } from "../../testing/hostTree";
import { gridLines } from "../../testing/pageGrid";
import { viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { expectWholeWords } from "../../testing/wholeWords";
import { pageLayoutFor, PageLayoutContext } from "../../theme/pageColumn";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { ToolList } from "./ToolList";
import type { ToolListProps } from "./ToolList";
import { toolListStates } from "./ToolList.states";

const draw = (props: ToolListProps) =>
  render(
    <ThemeProvider scheme="light">
      <ToolList {...props} />
    </ThemeProvider>,
  );

const at = (textScale: number) =>
  render(
    <ThemeProvider scheme="light" textScale={textScale}>
      <ToolList {...toolListStates.one} />
    </ThemeProvider>,
  );

const wide = (width: number) =>
  render(
    <ThemeProvider scheme="light">
      <PageLayoutContext.Provider value={pageLayoutFor("wide", width, 40)}>
        <ToolList {...toolListStates.all} />
      </PageLayoutContext.Provider>
    </ThemeProvider>,
  );
const rowSlugs = () =>
  gridLines("tool-list").map((line) =>
    line.flatMap((cell) =>
      within(cell)
        .getAllByRole("link")
        .map((link) => stringProp(link, "testID")),
    ),
  );
const slugs = toolListStates.all.tools.map((tool) => `tool-list-${tool.slug}`);

describe("ToolList", () => {
  it("lists every tool as one link, in the order given, named by its title and line", async () => {
    await draw(toolListStates.all);
    const links = screen.getAllByRole("link");
    expect(links.map((l) => stringProp(l, "accessibilityLabel")?.split(". ")[0])).toEqual([
      "Debt payoff methods compared",
      "When a 0% balance transfer ends",
      "Overdraft interest cost calculator",
      "Split a bill",
      "Childcare cost calculator",
      "Child Benefit calculator",
      "Mortgage overpayment or Stocks and Shares ISA",
      "Student loan repayment calculator",
      "What you keep from a pay rise",
      "Section 24 landlord tax calculator",
      "Pensions and income above £100,000",
    ]);
  });

  it("each row is at least 48 points and opens its slug", async () => {
    const onOpen = jest.fn();
    await draw({ ...toolListStates.one, onOpen });
    const row = screen.getByRole("link", {
      name: "Overdraft interest cost calculator. Estimate a year's interest on an arranged overdraft from the balance and rate you enter.",
    });
    expect(StyleSheet.flatten(row.props.style)).toMatchObject({ minHeight: 48, minWidth: 48 });
    await userEvent.setup().press(row);
    expect(onOpen).toHaveBeenCalledWith("overdraft-cost-and-payoff-calculator");
  });

  it("each tile is hidden from screen readers: the words name the row", async () => {
    await draw(toolListStates.one);
    expect(
      screen.getByTestId("tool-list-overdraft-cost-and-payoff-calculator-tile", {
        includeHiddenElements: true,
      }).props.accessibilityElementsHidden,
    ).toBe(true);
  });

  it.each(Object.entries(toolListStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<ToolList {...props} />);
  });

  describe("at large text (320 dp Android device check)", () => {
    const hidden = { includeHiddenElements: true };
    const rowId = "tool-list-overdraft-cost-and-payoff-calculator";
    const tileId = `${rowId}-tile`;

    afterEach(() => jest.restoreAllMocks());

    it.each([1.5, 2])(
      "at %d times text, the tile stays at 40 points, the row aligns to the top and keeps its chevron",
      async (scale) => {
        await at(scale);
        expect(StyleSheet.flatten(screen.getByTestId(rowId).props.style)).toMatchObject({
          flexDirection: "row",
          alignItems: "flex-start",
        });
        expect(StyleSheet.flatten(screen.getByTestId(tileId, hidden).props.style)).toMatchObject({
          width: 40,
          height: 40,
        });
        expect(JSON.stringify(screen.toJSON())).toContain("m9 18 6-6-6-6");
      },
    );

    it("at normal text size, the row is vertically centred and the tile is 40 points", async () => {
      jest
        .spyOn(Dimensions, "get")
        .mockReturnValue({ width: 390, height: 800, scale: 2, fontScale: 1 });
      await draw(toolListStates.one);
      expect(StyleSheet.flatten(screen.getByTestId(rowId).props.style)).toMatchObject({
        flexDirection: "row",
        alignItems: "center",
      });
      expect(StyleSheet.flatten(screen.getByTestId(tileId, hidden).props.style)).toMatchObject({
        width: 40,
        height: 40,
      });
    });

    it("just below 150% text, the row stays centred and the tile still grows with text", async () => {
      await at(1.4);
      expect(StyleSheet.flatten(screen.getByTestId(rowId).props.style)).toMatchObject({
        flexDirection: "row",
        alignItems: "center",
      });
      expect(StyleSheet.flatten(screen.getByTestId(tileId, hidden).props.style)).toMatchObject({
        width: 56,
        height: 56,
      });
    });

    it("the title and description break only between words", async () => {
      await at(2);
      await expectWholeWords(() => screen.getByText("Overdraft interest cost calculator"), 0.875);
      const description = screen.getByText(
        "Estimate a year's interest on an arranged overdraft from the balance and rate you enter.",
      );
      expect(description.props.numberOfLines).toBeUndefined();
      expect(description.props.onTextLayout).toBeDefined();
    });
  });

  describe("on a wide page (tablet plan, piece 3)", () => {
    it("puts each tool on a card of its own, two across as web's ToolsGrid, in the same order", async () => {
      await wide(1376);
      // Eleven tools, two across even where three would fit.
      expect(rowSlugs()).toEqual([
        slugs.slice(0, 2),
        slugs.slice(2, 4),
        slugs.slice(4, 6),
        slugs.slice(6, 8),
        slugs.slice(8, 10),
        slugs.slice(10),
      ]);
      expect(screen.getAllByRole("link").map((link) => stringProp(link, "testID"))).toEqual(slugs);
    });

    it("is the one card list under 840, as on a phone", async () => {
      await wide(839);
      expect(gridLines("tool-list")).toEqual([]);
      expect(screen.getAllByRole("link")).toHaveLength(11);
    });

    it("the whole of a stretched card is pressable: its row fills it", async () => {
      await wide(1376);
      for (const link of screen.getAllByRole("link")) {
        expect(viewStyle(link.parent?.props.style).flexGrow).toBe(1);
      }
    });

    it("a tool card still opens its slug", async () => {
      const onOpen = jest.fn();
      await render(
        <ThemeProvider scheme="light">
          <PageLayoutContext.Provider value={pageLayoutFor("wide", 1024, 40)}>
            <ToolList {...toolListStates.all} onOpen={onOpen} />
          </PageLayoutContext.Provider>
        </ThemeProvider>,
      );
      const [first] = toolListStates.all.tools;
      await userEvent.setup().press(screen.getByTestId(`tool-list-${first?.slug}`));
      expect(onOpen).toHaveBeenCalledWith(first?.slug);
    });
  });
});
