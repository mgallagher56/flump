import { render, screen, userEvent } from "@testing-library/react-native";
import { Dimensions, StyleSheet } from "react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { expectWholeWords } from "../../testing/wholeWords";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { ListRow } from "./ListRow";
import { listRowStates } from "./ListRow.states";

const chevrons = () => screen.queryAllByTestId("row-chevron", { includeHiddenElements: true });

afterEach(() => jest.restoreAllMocks());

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

  it("an action is a button with no chevron", async () => {
    await render(
      <ThemeProvider scheme="light">
        <ListRow {...listRowStates.action} />
      </ThemeProvider>,
    );
    expect(screen.getByRole("button", { name: "Sign out" })).toBeOnTheScreen();
    expect(chevrons()).toHaveLength(0);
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

  it("a tile takes the size it is given (the More list's 24 point stamps)", async () => {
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
    await expectWholeWords(() => screen.getByText("Cards and loans"), 0.5);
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
    "at %s on a 320dp phone, More row titles stack full width and shrink to 0.5 without mid-word breaks",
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
        await expectWholeWords(() => screen.getByText(label), 0.5);
        await screen.unmount();
      }
    },
  );
});
