import { render, screen, within } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import type { ViewStyle } from "react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider";
import { AccountGroup } from "./AccountGroup";
import { accountGroupStates } from "./AccountGroup.states";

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
    const header = StyleSheet.flatten(screen.getByTestId("g-header").props.style) as ViewStyle;
    // border.section in light, copied from native.generated.ts.
    expect(header).toMatchObject({ borderBottomWidth: 2, borderBottomColor: "#0f2a2a" });
    expect(screen.getByTestId("g-header-tile", { includeHiddenElements: true })).toBeTruthy();
  });

  it("the rows sit in the glass card (ruling 2)", async () => {
    await render(
      <ThemeProvider scheme="dark">
        <AccountGroup {...accountGroupStates.withTotal} testID="g" />
      </ThemeProvider>,
    );
    // The glass fill and border in Midnight (material.glass.*), not the figure card's overlay.
    const style = StyleSheet.flatten(screen.getByTestId("g-card").props.style) as ViewStyle;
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
    const kids = rows.children as unknown as Array<{ props: { style: ViewStyle } }>;
    // border.subtle in light, copied from native.generated.ts.
    expect(StyleSheet.flatten(kids[0]?.props.style)?.borderTopWidth).toBeUndefined();
    expect(StyleSheet.flatten(kids[1]?.props.style)).toMatchObject({
      borderTopWidth: 1,
      borderTopColor: "#d5e5e0",
    });
  });

  it.each(Object.entries(accountGroupStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<AccountGroup {...props} />);
  });
});
