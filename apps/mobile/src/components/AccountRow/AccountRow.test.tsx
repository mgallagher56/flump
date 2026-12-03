import { light } from "@flump/tokens/native";
import { render, screen, userEvent } from "@testing-library/react-native";
import { Dimensions, StyleSheet, type TextStyle } from "react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider";
import { AccountRow } from "./AccountRow";
import { accountRowStates } from "./AccountRow.states";

const ui = (props: Parameters<typeof AccountRow>[0]) => (
  <ThemeProvider scheme="light">
    <AccountRow {...props} />
  </ThemeProvider>
);

describe("AccountRow", () => {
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
    const style = StyleSheet.flatten(screen.getByText("£350").props.style) as TextStyle;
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
      (0xff000000 | Number.parseInt(light.colors["chart.series3"].slice(1), 16)) >>> 0;
    expect(JSON.stringify(screen.toJSON())).toContain(`"payload":${apricot}`);
  });

  it("with no onPress (offline) it is read-only: one item, no link and no chevron", async () => {
    await render(ui({ ...accountRowStates.readOnly, testID: "r" }));
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getByLabelText("Car loan, Personal loan, £8,400").props.accessible).toBe(true);
    expect(JSON.stringify(screen.toJSON())).not.toContain("m9 18 6-6-6-6");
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
    expect((StyleSheet.flatten(screen.getByText("Savings").props.style) as TextStyle).color).toBe(
      "#dddedf",
    );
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
    const name = screen.getByText("Residential mortgage").props;
    expect(name.numberOfLines).toBe(2);
    expect(name.adjustsFontSizeToFit).toBe(true);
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
});
