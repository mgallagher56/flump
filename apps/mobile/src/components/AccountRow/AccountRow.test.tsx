import { dark, light, spacing } from "@flump/tokens/native";
import { fireEvent, render, screen, userEvent, within } from "@testing-library/react-native";
import { Dimensions, StyleSheet } from "react-native";
import { asElement, stringProp } from "../../testing/hostTree";
import { textStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { expectWholeWords } from "../../testing/wholeWords";
import { ThemeProvider, useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { AccountRow } from "./AccountRow";
import { accountRowStates } from "./AccountRow.states";
import { createStyles, linkInset } from "./AccountRow.styles";

const ui = (props: Parameters<typeof AccountRow>[0]) => (
  <ThemeProvider scheme="light">
    <AccountRow {...props} />
  </ThemeProvider>
);

const at = (textScale: number) =>
  render(
    <ThemeProvider scheme="light" textScale={textScale}>
      <AccountRow {...accountRowStates.debtWithTile} testID="r" />
    </ThemeProvider>,
  );

/** Reads the row's pressed fill from the theme the provider gives. */
function PressedProbe({ seen }: { seen: Array<unknown> }) {
  seen.push(createStyles(useTheme()).pressed.backgroundColor);
  return null;
}

describe("AccountRow", () => {
  it.each([
    // 16 to the card's edge + a 40 tile + 12 between them.
    [1, 68],
    // The tile grows with the text: 16 + 40 x 1.2 + 12.
    [1.2, 76],
    // From 150% the row keeps its tile at 40.
    [1.5, 68],
  ])(
    "at text scale %s a link under the row starts %s points in, under the row's words",
    (scale, inset) => {
      expect(linkInset(spacing, scale)).toBe(inset);
    },
  );

  it("presses with the translucent row layer, as web's hover, not the opaque subtle step", async () => {
    const seen: Array<unknown> = [];
    for (const scheme of ["light", "dark"] as const) {
      await render(
        <ThemeProvider scheme={scheme}>
          <PressedProbe seen={seen} />
        </ThemeProvider>,
      );
    }
    expect(seen).toEqual([light.colors["surface.hover"], dark.colors["surface.hover"]]);
    expect(seen[0]).not.toBe(light.colors["surface.subtle"]);
  });

  it("with the balance off, neither draws nor reads a figure (the Pension list's one pot)", async () => {
    await render(ui(accountRowStates.balanceHidden));
    expect(screen.getByRole("link", { name: "Workplace pension, Current pot" })).toBeOnTheScreen();
    expect(screen.queryByText("£96,000")).toBeNull();
  });

  it("the balance is on by default", async () => {
    await render(ui({ ...accountRowStates.balanceHidden, showBalance: undefined }));
    expect(
      screen.getByRole("link", { name: "Workplace pension, Current pot, £96,000" }),
    ).toBeOnTheScreen();
  });

  it("offers its swipe actions in a screen reader's Actions menu too", async () => {
    const update = jest.fn();
    const edit = jest.fn();
    await render(
      ui({
        ...accountRowStates.asset,
        swipe: {
          open: false,
          onOpenChange: jest.fn(),
          actions: [
            { id: "update", label: "Update balance", onPress: update },
            { id: "edit", label: "Edit", onPress: edit },
          ],
        },
      }),
    );
    const link = screen.getByRole("link");
    expect(link.props.accessibilityActions).toEqual([
      { name: "update", label: "Update balance" },
      { name: "edit", label: "Edit" },
    ]);
    await fireEvent(link, "accessibilityAction", { nativeEvent: { actionName: "edit" } });
    expect(edit).toHaveBeenCalledTimes(1);
    expect(update).not.toHaveBeenCalled();
  });

  it("is one link read as name, type and balance, and opens the account", async () => {
    const onPress = jest.fn();
    await render(ui({ ...accountRowStates.jointDebt, onPress }));
    const row = screen.getByRole("link", {
      name: "Residential mortgage, Mortgage, Joint, 50%, £93,000",
    });
    await userEvent.setup().press(row);
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Mortgage · Joint, 50%")).toBeOnTheScreen();
  });

  it("a debt and an overdrawn account are positive figures in the ordinary text colour", async () => {
    await render(ui({ ...accountRowStates.overdrawn, testID: "r" }));
    expect(screen.getByText("£350")).toBeOnTheScreen();
    const style = textStyle(screen.getByText("£350").props.style);
    expect(style.color).toBe(light.colors["text.primary"]);
    expect(style.fontVariant).toEqual(["tabular-nums"]);
  });

  it("no type line when the name says it; an unknown balance is Not set, never £0", async () => {
    await render(ui(accountRowStates.noBalance));
    expect(screen.getByRole("link", { name: "Pension, Not set" })).toBeOnTheScreen();
    expect(screen.queryByText("£0")).toBeNull();
  });

  it("a debt's leading tile is apricot, hidden, and the row reads as before", async () => {
    await render(ui({ ...accountRowStates.debtWithTile, testID: "r" }));
    expect(
      screen.getByRole("link", { name: "Credit card, Credit card, Rate not added, £1,200" }),
    ).toBeOnTheScreen();
    const tile = screen.getByTestId("r-tile", { includeHiddenElements: true });
    expect(tile.props.accessibilityElementsHidden).toBe(true);
    // The stamp's ring and glyph in the debt ink, chart.series3 (IconTile), as native's ARGB brush.
    const apricot =
      (0xff_00_00_00 | Number.parseInt(light.colors["chart.series3"].slice(1), 16)) >>> 0;
    expect(JSON.stringify(screen.toJSON())).toContain(`"payload":${apricot}`);
  });

  it("with no onPress (offline) it is read-only: one item, no link and no chevron", async () => {
    await render(ui({ ...accountRowStates.readOnly, testID: "r" }));
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getByLabelText("Car loan, Loan, £8,400").props.accessible).toBe(true);
    expect(JSON.stringify(screen.toJSON())).not.toContain("m9 18 6-6-6-6");
  });

  it("a note's dot is sight only: the row is read with a comma there", async () => {
    await render(
      ui({
        ...accountRowStates.readOnly,
        note: "Below zero, check it · Not sent yet",
        testID: "r",
      }),
    );
    expect(
      screen.getByLabelText("Car loan, Loan, £8,400, Below zero, check it, Not sent yet"),
    ).toBeOnTheScreen();
    expect(screen.getByText("Below zero, check it · Not sent yet")).toBeOnTheScreen();
  });

  it("W1 row: the 40 point tile, 16 points in from the card's edge, 12 between tile and words", async () => {
    // The normal text size: the tile grows with the text, and Jest's window is at 200%.
    jest
      .spyOn(Dimensions, "get")
      .mockReturnValue({ width: 390, height: 800, scale: 2, fontScale: 1 });
    await render(ui({ ...accountRowStates.debtWithTile, testID: "r" }));
    const tile = screen.getByTestId("r-tile", { includeHiddenElements: true });
    expect(StyleSheet.flatten(tile.props.style)).toMatchObject({ width: 40, height: 40 });
    expect(StyleSheet.flatten(screen.getByTestId("r").props.style)).toMatchObject({
      paddingHorizontal: 16,
      gap: 12,
    });
    jest.restoreAllMocks();
  });

  it("the type line is lifted secondary text on the grained card in Midnight", async () => {
    await render(
      <ThemeProvider scheme="dark">
        <AccountRow {...accountRowStates.asset} />
      </ThemeProvider>,
    );
    // text.onCard.secondary, copied from native.generated.ts.
    expect(textStyle(screen.getByText("Savings").props.style).color).toBe("#dddedf");
  });

  it("is at least 48 points high", async () => {
    await render(ui({ ...accountRowStates.asset, testID: "r" }));
    const style = StyleSheet.flatten(screen.getByTestId("r").props.style);
    expect(style.minHeight).toBeGreaterThanOrEqual(48);
  });

  it.each(Object.entries(accountRowStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<AccountRow {...props} />);
  });
  it("the name breaks only between words, and the balance stays on one line", async () => {
    // Device check (M1 step 5, Android at font scale 2): "Busi / ness account".
    await render(ui({ ...accountRowStates.jointDebt, testID: "r" }));
    await expectWholeWords(() => screen.getByText("Residential mortgage"), 0.875);
    expect(screen.getByTestId("r-balance").props.numberOfLines).toBe(1);
  });
  it("a row that opens something has a chevron unless asked for none (web's Accounts rows)", async () => {
    const hidden = { includeHiddenElements: true };
    await render(ui({ ...accountRowStates.jointDebt, testID: "r" }));
    expect(screen.getByTestId("r-chevron", hidden)).toBeTruthy();
    await render(ui({ ...accountRowStates.jointDebt, chevron: false, testID: "r" }));
    expect(screen.queryByTestId("r-chevron", hidden)).toBeNull();
    expect(
      screen.getByRole("link", { name: "Residential mortgage, Mortgage, Joint, 50%, £93,000" }),
    ).toBeOnTheScreen();
  });
  describe('at the largest text size (M1 step 5 round 2, iOS: "Persona / l current")', () => {
    const hidden = { includeHiddenElements: true };

    it("from 150% the balance sits under the name and type, never on the name's line", async () => {
      await at(1.5);
      const words = screen.getByTestId("r-words");
      expect(within(words).getByTestId("r-balance")).toBeOnTheScreen();
      // Last in the words column: name, type line, then the figure.
      const kids = words.children.map(asElement);
      expect(stringProp(kids.at(-1), "testID")).toBe("r-balance");
      expect(StyleSheet.flatten(screen.getByTestId("r").props.style)).toMatchObject({
        flexDirection: "row",
        alignItems: "flex-start",
      });
      // The figure keeps its one line and its floor (Money's fitScale: numeric.sm 14 / body.md 16).
      const balance = screen.getByTestId("r-balance").props;
      expect(balance.numberOfLines).toBe(1);
      expect(balance.minimumFontScale).toBe(0.875);
    });

    it("below 150% the balance sits beside the words, as web's row", async () => {
      await at(1.4);
      expect(within(screen.getByTestId("r-words")).queryByTestId("r-balance")).toBeNull();
      expect(screen.getByTestId("r-balance")).toBeOnTheScreen();
      expect(StyleSheet.flatten(screen.getByTestId("r").props.style)).toMatchObject({
        alignItems: "center",
      });
    });

    it("the tile stays at web's 40 points, so it takes no width from the name", async () => {
      await at(2);
      const tile = screen.getByTestId("r-tile", hidden);
      expect(StyleSheet.flatten(tile.props.style)).toMatchObject({ width: 40, height: 40 });
    });

    it("the type line breaks only between words", async () => {
      await at(2);
      expect(screen.getByText("Credit card · Rate not added").props.numberOfLines).toBeUndefined();
      expect(screen.getByText("Credit card · Rate not added").props.onTextLayout).toBeDefined();
    });
  });
});
