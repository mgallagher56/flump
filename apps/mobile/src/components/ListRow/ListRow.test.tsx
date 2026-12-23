import { light } from "@flump/tokens/native";
import { act, fireEvent, render, screen, userEvent, within } from "@testing-library/react-native";
import { Dimensions, StyleSheet } from "react-native";
import { callProp } from "../../testing/hostTree";
import { textStyle, viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { expectWholeWords } from "../../testing/wholeWords";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { ListRow } from "./ListRow";
import type { ListRowProps } from "./ListRow";
import { listRowStates } from "./ListRow.states";

const chevrons = () => screen.queryAllByTestId("row-chevron", { includeHiddenElements: true });

afterEach(() => jest.restoreAllMocks());

/** The size the stacked tile row's label is drawn at after it has shrunk as far as it may. */
async function drawnAt(fontScale: number): Promise<number> {
  jest.spyOn(Dimensions, "get").mockReturnValue({ width: 320, height: 640, scale: 2, fontScale });
  await render(
    <ThemeProvider scheme="light">
      <ListRow {...listRowStates.smallTile} />
    </ThemeProvider>,
  );
  for (let i = 0; i < 30; i += 1) {
    await act(() => {
      callProp(screen.getByText("Pension"), "onTextLayout", {
        nativeEvent: { lines: [{ text: "Pens" }, { text: "ion" }] },
      });
    });
  }
  // The style's size is before the system's text size, which multiplies it.
  const size = textStyle(screen.getByText("Pension").props.style).fontSize ?? 0;
  await screen.unmount();
  jest.restoreAllMocks();
  return size * fontScale;
}

/** One row, in light. */
const drawRow = (props: ListRowProps) =>
  render(
    <ThemeProvider scheme="light">
      <ListRow {...props} />
    </ThemeProvider>,
  );

describe("ListRow", () => {
  it("is a link named by its label, at least 48 high, that calls onPress", async () => {
    jest.useRealTimers();
    const user = userEvent.setup();
    const onPress = jest.fn();
    await render(
      <ThemeProvider scheme="light">
        <ListRow label="Pension" icon="coins" onPress={onPress} />
      </ThemeProvider>,
    );
    const row = screen.getByRole("link", { name: "Pension" });
    expect(StyleSheet.flatten(row.props.style)).toMatchObject({ minHeight: 48, minWidth: 48 });
    await user.press(row);
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(chevrons()).toHaveLength(1);
  });

  it("an accessibilityLabel names the row in place of the label", async () => {
    await render(
      <ThemeProvider scheme="light">
        <ListRow label="Sam Taylor" accessibilityLabel="Profile, Sam Taylor" onPress={jest.fn()} />
      </ThemeProvider>,
    );
    expect(screen.getByRole("link", { name: "Profile, Sam Taylor" })).toBeOnTheScreen();
    expect(screen.getByText("Sam Taylor")).toBeOnTheScreen();
  });

  it("details sit under the label and are read with it", async () => {
    await drawRow(listRowStates.details);
    const { label, details } = listRowStates.details;
    expect(screen.getByRole("button", { name: [label, ...details].join(", ") })).toBeOnTheScreen();
    for (const line of details) {
      expect(screen.getByText(line)).toBeOnTheScreen();
    }
  });

  it("a danger row draws its label in the danger colour", async () => {
    await drawRow(listRowStates.danger);
    expect(textStyle(screen.getByText(listRowStates.danger.label).props.style).color).toBe(
      light.colors["status.danger.text"],
    );
  });

  it("while busy, is announced as busy and ignores presses", async () => {
    const onPress = jest.fn();
    await drawRow({ ...listRowStates.busy, onPress });
    const row = screen.getByRole("link");
    expect(row).toBeBusy();
    await fireEvent.press(row);
    expect(onPress).not.toHaveBeenCalled();
  });

  it("an action is a button with no chevron", async () => {
    await render(
      <ThemeProvider scheme="light">
        <ListRow {...listRowStates.action} />
      </ThemeProvider>,
    );
    expect(screen.getByRole("button", { name: "Sign out" })).toBeOnTheScreen();
    expect(chevrons()).toHaveLength(0);
  });

  it("a selected row is filled and announced as selected; a plain row says nothing of it", async () => {
    await drawRow(listRowStates.selected);
    const row = screen.getByRole("button", { name: "Preferences" });
    expect(row).toBeSelected();
    expect(StyleSheet.flatten(row.props.style)).toMatchObject({
      backgroundColor: light.colors["primary.subtle"],
    });
    expect(textStyle(screen.getByText("Preferences").props.style)).toMatchObject({
      color: light.colors.primary,
      fontWeight: "600",
    });
    await drawRow(listRowStates.notSelected);
    const other = screen.getByRole("button", { name: "This phone" });
    expect(other).not.toBeSelected();
    expect(other.props.accessibilityState).toMatchObject({ selected: false });
    expect(StyleSheet.flatten(other.props.style).backgroundColor).toBeUndefined();
    await drawRow(listRowStates.noIcon);
    expect(
      screen.getByRole("link", { name: "This phone" }).props.accessibilityState?.selected,
    ).toBeUndefined();
  });

  it("a selected row still shows pressed feedback: its fill, dimmed", async () => {
    await drawRow(listRowStates.selected);
    const row = screen.getByRole("button", { name: "Preferences" });
    expect(StyleSheet.flatten(row.props.style).opacity).toBeUndefined();
    // A finger held on the row (Pressability's grant), so its pressed style shows.
    await fireEvent(row, "responderGrant", {
      persist: () => {},
      currentTarget: { measure: () => {} },
      nativeEvent: {
        changedTouches: [],
        identifier: 0,
        locationX: 0,
        locationY: 0,
        pageX: 0,
        pageY: 0,
        target: 0,
        timestamp: 1,
        touches: [],
      },
    });
    expect(
      StyleSheet.flatten(screen.getByRole("button", { name: "Preferences" }).props.style),
    ).toMatchObject({
      backgroundColor: light.colors["primary.subtle"],
      opacity: 0.7,
    });
  });

  it("a tile takes the icon's place, hidden from screen readers; the name stays the label", async () => {
    // At the normal text size: the tile grows with the text, and Jest's window is at 200%.
    jest
      .spyOn(Dimensions, "get")
      .mockReturnValue({ width: 390, height: 800, scale: 2, fontScale: 1 });
    await render(
      <ThemeProvider scheme="light">
        <ListRow {...listRowStates.tile} testID="row" />
      </ThemeProvider>,
    );
    expect(screen.getByRole("link", { name: "Cards and loans" })).toBeOnTheScreen();
    const tile = screen.getByTestId("row-tile", { includeHiddenElements: true });
    expect(tile.props.accessibilityElementsHidden).toBe(true);
    expect(StyleSheet.flatten(tile.props.style)).toMatchObject({ width: 40, height: 40 });
  });

  it("a tile takes the size it is given (the More grid's 24 point stamps)", async () => {
    jest
      .spyOn(Dimensions, "get")
      .mockReturnValue({ width: 390, height: 800, scale: 2, fontScale: 1 });
    await render(
      <ThemeProvider scheme="light">
        <ListRow {...listRowStates.smallTile} testID="row" />
      </ThemeProvider>,
    );
    const tile = screen.getByTestId("row-tile", { includeHiddenElements: true });
    expect(StyleSheet.flatten(tile.props.style)).toMatchObject({ width: 24, height: 24 });
  });

  it("no tile without one", async () => {
    await render(
      <ThemeProvider scheme="light">
        <ListRow {...listRowStates.page} testID="row" />
      </ThemeProvider>,
    );
    expect(screen.queryByTestId("row-tile", { includeHiddenElements: true })).toBeNull();
  });

  it.each(Object.entries(listRowStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<ListRow {...props} />);
  });

  it("the label breaks only between words (wholeWords)", async () => {
    await render(
      <ThemeProvider scheme="light">
        <ListRow {...listRowStates.tile} />
      </ThemeProvider>,
    );
    await expectWholeWords(() => screen.getByText("Cards and loans"), 0.875);
  });

  it("at normal text size, keeps row layout and the 0.875 wholeWords floor", async () => {
    jest
      .spyOn(Dimensions, "get")
      .mockReturnValue({ width: 390, height: 800, scale: 2, fontScale: 1 });
    await render(
      <ThemeProvider scheme="light">
        <ListRow {...listRowStates.tile} testID="row" />
      </ThemeProvider>,
    );
    expect(StyleSheet.flatten(screen.getByTestId("row").props.style)).toMatchObject({
      flexDirection: "row",
      alignItems: "center",
    });
    await expectWholeWords(() => screen.getByText("Cards and loans"), 0.875);
  });

  it.each([
    ["Android 200%", 2],
    ["iOS AX5", 3.1],
  ] as const)(
    "at %s on a 320dp phone, More row titles stack full width and break only between words",
    async (_name, fontScale) => {
      jest
        .spyOn(Dimensions, "get")
        .mockReturnValue({ width: 320, height: 640, scale: 2, fontScale });
      for (const [id, label] of [
        ["retirement", "Retirement"],
        ["tax", "Self Assessment"],
      ] as const) {
        await render(
          <ThemeProvider scheme="light">
            <ListRow
              label={label}
              tile={{ name: "coins", tone: "teal", size: 24 }}
              testID={`more-row-${id}`}
              onPress={() => {}}
            />
          </ThemeProvider>,
        );
        expect(StyleSheet.flatten(screen.getByTestId(`more-row-${id}`).props.style)).toMatchObject({
          flexDirection: "column",
          alignItems: "stretch",
        });
        expect(
          StyleSheet.flatten(
            screen.getByTestId(`more-row-${id}-tile`, { includeHiddenElements: true }).props.style,
          ),
        ).toMatchObject({ width: 24, height: 24 });
        // body.md 16 to 14, and past 200% text down to its size at 200%.
        await expectWholeWords(() => screen.getByText(label), Math.min(0.875, 2 / fontScale));
        await screen.unmount();
      }
    },
  );

  it("stacked at 150% text, the label is never drawn smaller than at 100%", async () => {
    const atDefault = await drawnAt(1);
    expect(await drawnAt(1.5)).toBeGreaterThanOrEqual(atDefault);
  });

  it.each([
    ["an action row (no chevron)", listRowStates.action, "button", 0],
    ["a row with no leading icon", listRowStates.noIcon, "link", 1],
  ] as const)("stacked at large text, %s keeps its label whole", async (_name, props, role, n) => {
    jest
      .spyOn(Dimensions, "get")
      .mockReturnValue({ width: 320, height: 640, scale: 2, fontScale: 2 });
    await render(
      <ThemeProvider scheme="light">
        <ListRow {...props} testID="row" />
      </ThemeProvider>,
    );
    expect(StyleSheet.flatten(screen.getByTestId("row").props.style)).toMatchObject({
      flexDirection: "column",
      alignItems: "stretch",
    });
    expect(screen.getByRole(role, { name: props.label })).toBeOnTheScreen();
    expect(chevrons()).toHaveLength(n);
    await expectWholeWords(() => screen.getByText(props.label), 0.875);
  });

  it("stacked at large text, a row with no icon or tile keeps its chevron on the label's line", async () => {
    // iPad device pass, 21 December 2026: Settings' chevrons sat on a line of their own above.
    jest
      .spyOn(Dimensions, "get")
      .mockReturnValue({ width: 390, height: 844, scale: 3, fontScale: 3.1 });
    await drawRow({ ...listRowStates.noIcon, testID: "row" });
    const line = within(screen.getByTestId("row-header"));
    expect(line.getByText("This phone")).toBeOnTheScreen();
    expect(line.getByTestId("row-chevron", { includeHiddenElements: true })).toBeOnTheScreen();
    expect(screen.getAllByText("This phone")).toHaveLength(1);
    // The chevron keeps its 16 points: grown to 32 it broke "Preferences" inside the word at 375.
    const width = (row: typeof line) =>
      viewStyle(row.getByTestId("row-chevron", { includeHiddenElements: true }).props.style).width;
    expect(width(line)).toBe(16);
    await screen.unmount();
    // With a tile the label keeps the full row width under the tile and chevron.
    await drawRow({ ...listRowStates.tile, testID: "row" });
    const tiled = within(screen.getByTestId("row-header"));
    expect(tiled.queryByText("Cards and loans")).toBeNull();
    expect(width(tiled)).toBe(32);
    expect(screen.getAllByText("Cards and loans")).toHaveLength(1);
  });

  it("a tag sits before the chevron and is read after the label", async () => {
    await drawRow({ ...listRowStates.comingSoon, testID: "row" });
    expect(screen.getByTestId("row-badge")).toHaveTextContent("Coming soon");
    expect(screen.getByRole("link", { name: "Savings Coming soon" })).toBeOnTheScreen();
    expect(chevrons()).toHaveLength(1);
  });

  it("stacked at large text, the tag follows the label, so it is still read after it", async () => {
    jest
      .spyOn(Dimensions, "get")
      .mockReturnValue({ width: 320, height: 640, scale: 2, fontScale: 2 });
    await drawRow({ ...listRowStates.comingSoon, testID: "row" });
    expect(screen.getByRole("link", { name: "Savings Coming soon" })).toBeOnTheScreen();
    expect(chevrons()).toHaveLength(1);
  });
});
