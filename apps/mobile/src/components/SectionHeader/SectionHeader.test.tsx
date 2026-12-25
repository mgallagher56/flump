import { render, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { inkedPaths } from "../../testing/hostTree";
import { expectStampLeavesRoom } from "../../testing/stampAtLargeText";
import { textStyle, viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { SectionHeader } from "./SectionHeader";
import { sectionHeaderStates } from "./SectionHeader.states";

const HIDDEN = { includeHiddenElements: true } as const;

/** The stamp glyph's ink: its first part outside the mask (the mask holds the cut-outs). */
function glyphStroke(): unknown {
  const stroke: unknown = inkedPaths()[0]?.props.stroke;
  return stroke;
}
/** react-native-svg hands a solid colour to native as an unsigned ARGB integer. */
const brush = (hex: string) => ({
  type: 0,
  payload: (0xff_00_00_00 | Number.parseInt(hex.slice(1), 16)) >>> 0,
});
const boxOf = (testID: string) => viewStyle(screen.getByTestId(testID, HIDDEN).props.style);
const wordsStyle = () => viewStyle(screen.getByRole("header").parent?.parent?.props.style);

describe("SectionHeader", () => {
  it("its stamp stops growing at large text, so the heading has the room", async () => {
    await expectStampLeavesRoom(
      <SectionHeader {...sectionHeaderStates.withTile} testID="s" />,
      "s-tile",
    );
  });

  it("the title is a heading, with its one line under it", async () => {
    await render(
      <ThemeProvider scheme="light">
        <SectionHeader {...sectionHeaderStates.withTile} />
      </ThemeProvider>,
    );
    expect(screen.getByRole("header", { name: "Your debts" })).toBeOnTheScreen();
    expect(screen.getByText("The balance you owe on each, highest first.")).toBeOnTheScreen();
  });

  // Expected colours copied from native.generated.ts (border.section).
  it.each([
    ["light", "#0f2a2a"],
    ["dark", "#737c88"],
  ] as const)("in %s, sits on a 2 point rule in %s", async (scheme, rule) => {
    await render(
      <ThemeProvider scheme={scheme}>
        <SectionHeader {...sectionHeaderStates.withTile} testID="s" />
      </ThemeProvider>,
    );
    expect(boxOf("s")).toMatchObject({
      flexDirection: "row",
      alignItems: "flex-start",
      borderBottomWidth: 2,
      borderBottomColor: rule,
    });
  });

  it("leads with the stamp tile at its 40 point default in the given tone, hidden from screen readers", async () => {
    await render(
      <ThemeProvider scheme="light">
        <SectionHeader {...sectionHeaderStates.withTile} testID="s" />
      </ThemeProvider>,
    );
    const header = screen.getByTestId("s", HIDDEN);
    const tile = screen.getByTestId("s-tile", HIDDEN);
    // First in the row, before the words.
    expect(header.children[0]).toBe(tile);
    expect(tile.props.accessibilityElementsHidden).toBe(true);
    expect(screen.queryByTestId("s-tile")).toBeNull();
    // Jest's window is at 200% text, where the stamp keeps its own size.
    expect(Number(StyleSheet.flatten(tile.props.style).width)).toBe(40);
    // Apricot for debt (chart.series3, copied from native.generated.ts), never rose.
    expect(glyphStroke()).toEqual(brush("#c26a18"));
  });

  it("a title alone sits level with the tile; over a description the title keeps the tile's height and the words start at the top", async () => {
    const { description, ...alone } = sectionHeaderStates.withTile;
    expect(description).toBeTruthy();
    const view = await render(
      <ThemeProvider scheme="light" textScale={1.1}>
        <SectionHeader {...alone} />
      </ThemeProvider>,
    );
    expect(screen.getByRole("header").parent?.parent).toHaveStyle({ alignSelf: "center" });
    await view.rerender(
      <ThemeProvider scheme="light" textScale={1.1}>
        <SectionHeader {...alone} description={description} />
      </ThemeProvider>,
    );
    expect(screen.getByRole("header").parent?.parent).not.toHaveStyle({ alignSelf: "center" });
    // The title sits in a box as tall as the tile, centred, so it is level with the tile.
    expect(viewStyle(screen.getByRole("header").parent?.props.style)).toMatchObject({
      // 44 points: the tile's 40, grown with the test's 110% text.
      minHeight: 44,
      justifyContent: "center",
    });
  });

  it("puts its button beside the words, which wrap above it when they need the room", async () => {
    await render(
      <ThemeProvider scheme="light" textScale={1.1}>
        <SectionHeader
          {...sectionHeaderStates.withTile}
          action={<Button label="Add a goal" icon="plus" size="sm" />}
        />
      </ThemeProvider>,
    );
    const button = screen.getByRole("button", { name: "Add a goal" });
    const words = screen.getByRole("header").parent?.parent;
    expect(button.parent?.parent).toBe(words?.parent);
    expect(words?.parent).toHaveStyle({ flexDirection: "row", flexWrap: "wrap" });
  });

  it("a title alone keeps only its own width, so its button stays beside it on a phone", async () => {
    const action = <Button label="Add a payment" icon="plus" size="sm" />;
    const { description, ...alone } = sectionHeaderStates.withTile;
    const view = await render(
      <ThemeProvider scheme="light" textScale={1.1}>
        <SectionHeader {...alone} action={action} />
      </ThemeProvider>,
    );
    expect(wordsStyle()).toMatchObject({ flexGrow: 0, flexShrink: 1, flexBasis: "auto" });
    expect(wordsStyle().flex).toBeUndefined();
    expect(wordsStyle().minWidth).toBeUndefined();
    expect(screen.getByRole("header").parent?.parent?.parent).toHaveStyle({
      justifyContent: "space-between",
    });
    await view.rerender(
      <ThemeProvider scheme="light" textScale={1.1}>
        <SectionHeader {...alone} description={description} action={action} />
      </ThemeProvider>,
    );
    expect(wordsStyle()).toMatchObject({ flex: 1, minWidth: 144 });
  });

  it.each([
    [1.1, "row"],
    [2, "column"],
  ] as const)(
    "at %s times text, the words and button sit in a %s",
    async (textScale, direction) => {
      await render(
        <ThemeProvider scheme="light" textScale={textScale}>
          <SectionHeader
            {...sectionHeaderStates.accounts}
            action={<Button label="Add a goal" icon="plus" size="sm" />}
          />
        </ThemeProvider>,
      );
      const words = screen.getByRole("header").parent?.parent;
      expect(words?.parent).toHaveStyle({ flexDirection: direction });
    },
  );

  it("no tile when none is given; the words and rule stay", async () => {
    await render(
      <ThemeProvider scheme="light">
        <SectionHeader {...sectionHeaderStates.noTile} testID="s" />
      </ThemeProvider>,
    );
    expect(screen.queryByTestId("s-tile", HIDDEN)).toBeNull();
    expect(screen.getByRole("header", { name: "Not counted in net worth" })).toBeOnTheScreen();
    expect(boxOf("s").borderBottomWidth).toBe(2);
  });

  it("a description said elsewhere is drawn but skipped by a screen reader; by default it is read", async () => {
    await render(
      <ThemeProvider scheme="light">
        <SectionHeader {...sectionHeaderStates.saidElsewhere} testID="h" />
        <SectionHeader {...sectionHeaderStates.accounts} testID="a" />
      </ThemeProvider>,
    );
    const joint = "This is the whole balance for each month. Your share is 50% of it.";
    expect(screen.queryByText(joint)).toBeNull();
    expect(screen.getByTestId("h-description", HIDDEN)).toHaveTextContent(joint);
    expect(screen.getByRole("header", { name: "Balance history" })).toBeOnTheScreen();
    expect(screen.getByTestId("a-description")).toHaveTextContent(
      "Your saved balances for the money and property you own.",
    );
  });

  it("the description is secondary text on the canvas", async () => {
    await render(
      <ThemeProvider scheme="dark">
        <SectionHeader {...sectionHeaderStates.accounts} />
      </ThemeProvider>,
    );
    const words = textStyle(
      screen.getByText("Your saved balances for the money and property you own.").props.style,
    );
    expect(words.color).toBe("#cdd1d7");
  });

  it.each(Object.entries(sectionHeaderStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<SectionHeader {...props} />);
  });
});
