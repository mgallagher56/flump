import { render, screen, within } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { asElement } from "../../testing/hostTree";
import { viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { HideAmountsContext } from "../../theme/hideAmounts";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { AccountRow } from "../AccountRow/AccountRow";
import { accountRowStates } from "../AccountRow/AccountRow.states";
import { figureWorkingStates } from "../FigureWorking/FigureWorking.states";
import { AccountGroup } from "./AccountGroup";
import { accountGroupStates } from "./AccountGroup.states";

/** Rows keyed by account id, in the order given. */
const rowsById = (...ids: Array<"a1" | "c1">) =>
  ids.map((id) => (
    <AccountRow
      key={id}
      {...(id === "a1" ? accountRowStates.asset : accountRowStates.nameSaysType)}
      testID={`row-${id}`}
    />
  ));

/** A group with a total and its working, amounts hidden or shown (E12 S18). */
const hideable = (hidden: boolean, ids: Array<"a1" | "c1"> = ["c1", "a1"]) => (
  <ThemeProvider scheme="light">
    <HideAmountsContext.Provider value={{ hidden }}>
      <AccountGroup
        {...accountGroupStates.withTotal}
        total={{
          label: "Total you own",
          value: 11_000,
          working: figureWorkingStates.sum.working,
        }}
        testID="g"
      >
        {rowsById(...ids)}
      </AccountGroup>
    </HideAmountsContext.Provider>
  </ThemeProvider>
);

describe("AccountGroup", () => {
  it("a heading, its line, the rows and the total read as one item", async () => {
    await render(
      <ThemeProvider scheme="light">
        <AccountGroup {...accountGroupStates.withTotal} testID="g" />
      </ThemeProvider>,
    );
    expect(screen.getByRole("header", { name: "What you own" })).toBeOnTheScreen();
    expect(screen.getAllByRole("link")).toHaveLength(2);
    expect(screen.getByTestId("g-total").props.accessibilityLabel).toBe("Total you own, £11,000");
    expect(screen.getByText("£11,000")).toBeOnTheScreen();
  });

  it("no total when none is given; the footnote when it is", async () => {
    await render(
      <ThemeProvider scheme="light">
        <AccountGroup {...accountGroupStates.withFootnote} testID="g" />
      </ThemeProvider>,
    );
    expect(screen.queryByTestId("g-total")).toBeNull();
    expect(screen.getByText(/Repayments come out of your pay/)).toBeOnTheScreen();
  });

  it("opens on the section header and its rule, with the tile when given one", async () => {
    await render(
      <ThemeProvider scheme="light">
        <AccountGroup {...accountGroupStates.withTile} testID="g" />
      </ThemeProvider>,
    );
    const header = viewStyle(screen.getByTestId("g-header").props.style);
    // border.section in light, copied from native.generated.ts.
    expect(header).toMatchObject({ borderBottomWidth: 2, borderBottomColor: "#c8dcd5" });
    expect(screen.getByTestId("g-header-tile", { includeHiddenElements: true })).toBeTruthy();
  });

  it("the rows sit in the glass card (ruling 2)", async () => {
    await render(
      <ThemeProvider scheme="dark">
        <AccountGroup {...accountGroupStates.withTotal} testID="g" />
      </ThemeProvider>,
    );
    // The glass fill and border in Midnight (material.glass.*), not the figure card's overlay.
    const style = viewStyle(screen.getByTestId("g-card").props.style);
    expect(style.backgroundColor).toBe("#1d2128");
    expect(style.borderColor).toBe("#303740");
  });

  it("the rows touch, with web's fine line between them and none above the first (step 5 r2, D)", async () => {
    await render(
      <ThemeProvider scheme="light">
        <AccountGroup {...accountGroupStates.withTotal} testID="g" />
      </ThemeProvider>,
    );
    const rows = screen.getByTestId("g-rows");
    // No gap: a tap anywhere between two rows lands on one of them.
    expect(StyleSheet.flatten(rows.props.style)).toMatchObject({ gap: 0 });
    // The Card's own children gap would part the rows; they and the total sit in one block inside it.
    expect(within(rows).getAllByRole("link")).toHaveLength(2);
    expect(within(rows).getByTestId("g-total")).toBeOnTheScreen();
    const kids = rows.children.map(asElement);
    // border.subtle in light, copied from native.generated.ts.
    expect(StyleSheet.flatten(kids[0]?.props.style)?.borderTopWidth).toBeUndefined();
    expect(StyleSheet.flatten(kids[1]?.props.style)).toMatchObject({
      borderTopWidth: 1,
      borderTopColor: "#d5e5e0",
    });
  });

  it("hidden: every row sits in its own wrapper, keyed by its id, so a row that becomes first is not remounted", async () => {
    await render(hideable(true, ["c1", "a1"]));
    const rows = screen.getByTestId("g-rows");
    // Two row wrappers, then the total's line.
    expect(rows.children.map(asElement)).toHaveLength(3);
    const savings = screen.getByTestId("row-a1");
    const current = screen.getByTestId("row-c1");
    await screen.rerender(hideable(true, ["a1", "c1"]));
    expect(screen.getByTestId("row-a1")).toBe(savings);
    expect(screen.getByTestId("row-c1")).toBe(current);
    const kids = screen.getByTestId("g-rows").children.map(asElement);
    expect(StyleSheet.flatten(kids[0]?.props.style)?.borderTopWidth).toBeUndefined();
    expect(StyleSheet.flatten(kids[1]?.props.style)).toMatchObject({ borderTopWidth: 1 });
  });

  it("the total's button follows its words, so the figure ends on the rows' edge", async () => {
    await render(hideable(false));
    const words = screen.getByTestId("g-total-working-row");
    expect(within(words).getByRole("button", { name: /worked out/ })).toBeOnTheScreen();
    expect(within(words).queryByText("£11,000", { includeHiddenElements: true })).toBeNull();
    // Drawn once, and read once: with the words.
    const figure = screen.getByText("£11,000", { includeHiddenElements: true });
    expect(figure).toBeTruthy();
    expect(screen.queryByText("£11,000")).toBeNull();
  });

  it("switching Hide amounts keeps the total line mounted and withdraws its working", async () => {
    await render(hideable(false));
    const total = screen.getByTestId("g-total");
    expect(total.props.accessibilityLabel).toBe("Total you own, £11,000");
    expect(
      screen.getByRole("button", { name: "How left over each month is worked out" }),
    ).toBeOnTheScreen();

    await screen.rerender(hideable(true));
    expect(screen.getByTestId("g-total")).toBe(total);
    expect(screen.getByTestId("g-total").props.accessibilityLabel).toBe("Total you own, Hidden");
    expect(screen.queryByRole("button", { name: /worked out/ })).toBeNull();

    await screen.rerender(hideable(false));
    expect(screen.getByTestId("g-total")).toBe(total);
    expect(screen.getByRole("button", { name: /worked out/ })).toBeOnTheScreen();
  });

  it.each(Object.entries(accountGroupStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<AccountGroup {...props} />);
  });

  it.each([
    [1.4, "row"],
    [1.5, undefined],
  ])("at %s times text the total's figure is laid out: %s", async (scale, direction) => {
    await render(
      <ThemeProvider scheme="light" textScale={scale}>
        <AccountGroup {...accountGroupStates.withTotal} testID="g" />
      </ThemeProvider>,
    );
    // No direction is a column: the figure goes under its label.
    expect(viewStyle(screen.getByTestId("g-total").props.style).flexDirection).toBe(direction);
  });
});
