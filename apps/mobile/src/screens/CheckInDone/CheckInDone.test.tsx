import { dark, light } from "@flump/tokens/native";
import { render, screen, userEvent, within } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { hostElements, stringProp } from "../../testing/hostTree";
import { phoneReducesMotion, renderInMotion, styleNow } from "../../testing/motion";
import { resetPlayed } from "../../theme/entrance";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { CheckInDone } from "./CheckInDone";

// Made up for the test: net worth £52,100 in November, £320 more than October's £51,780.
const summary = {
  changed: [],
  netWorth: 52_100,
  change: 320,
  previousMonth: "2026-10",
};

async function done(scheme: "light" | "dark" = "light") {
  const onDone = jest.fn();
  const onChangeBalance = jest.fn();
  await render(
    <ThemeProvider scheme={scheme}>
      <CheckInDone
        month="2026-11"
        summary={summary}
        onDone={onDone}
        onChangeBalance={onChangeBalance}
      />
    </ThemeProvider>,
  );
  return { onDone, onChangeBalance };
}

describe("CheckInDone (W4 finished layout)", () => {
  it("opens with web's finished picture, hidden from screen readers, above the heading", async () => {
    await done();
    const scene = screen.getByTestId("check-in-done-scene", { includeHiddenElements: true });
    expect(scene.props.accessibilityElementsHidden).toBe(true);
    expect(screen.queryByTestId("check-in-done-scene")).toBeNull();
    const ids = hostElements()
      .map((node) => stringProp(node, "testID"))
      .filter((id) => id === "check-in-done-scene" || id === "check-in-brief");
    expect(ids).toEqual(["check-in-done-scene", "check-in-brief"]);
  });

  it("settles the finished picture as it appears", async () => {
    resetPlayed();
    phoneReducesMotion(false);
    await renderInMotion(
      <CheckInDone
        month="2026-11"
        summary={summary}
        onDone={jest.fn()}
        onChangeBalance={jest.fn()}
      />,
    );
    expect(styleNow("check-in-done-scene-settle").opacity).toBe(0);
  });

  it("shows net worth on the mint card, read as one item with its change", async () => {
    await done("dark");
    const card = screen.getByTestId("check-in-net-worth");
    expect(card.props.accessibilityLabel).toMatch(/^Net worth, £52,100, /);
    expect(card.props.accessibilityLabel).toContain("£320");
    expect(StyleSheet.flatten(card.props.style).backgroundColor).toBe(
      dark.colors["surface.mintCard"],
    );
  });

  it("puts Change a balance and Done on one line, the quiet action first", async () => {
    const { onDone, onChangeBalance } = await done();
    const change = screen.getByTestId("check-in-change-balance");
    const finish = screen.getByTestId("check-in-done");
    const actions = screen.getByTestId("check-in-actions");
    expect(StyleSheet.flatten(actions.props.style)).toMatchObject({
      flexDirection: "row",
      flexWrap: "wrap",
    });
    expect(
      within(actions)
        .getAllByRole("button")
        .map((b) => String(b.props.testID)),
    ).toEqual(["check-in-change-balance", "check-in-done"]);
    await userEvent.setup().press(finish);
    await userEvent.setup().press(change);
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onChangeBalance).toHaveBeenCalledTimes(1);
  });

  it("keeps the mint card's words in the ordinary ink", async () => {
    await done();
    const label = StyleSheet.flatten(screen.getByText("Net worth").props.style);
    expect(label.color).toBe(light.colors["text.primary"]);
  });
});
