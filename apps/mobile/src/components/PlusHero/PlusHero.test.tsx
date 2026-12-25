import { act, fireEvent, render, screen } from "@testing-library/react-native";
import type { ComponentProps } from "react";
import { StyleSheet } from "react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { TALLEST_SHADOWED } from "../Card/Card.styles";
import { PlusHero } from "./PlusHero";
import { plusHeroStates as states } from "./PlusHero.states";

const show = (props: ComponentProps<typeof PlusHero>) =>
  render(
    <ThemeProvider scheme="light">
      <PlusHero {...props} />
    </ThemeProvider>,
  );

/** Lays the card out this tall, and says whether it is then drawn with a shadow. */
async function isShadowedAt(height: number) {
  await act(async () => {
    await fireEvent(screen.getByTestId("plus-hero"), "layout", {
      nativeEvent: { layout: { x: 0, y: 0, width: 358, height } },
    });
  });
  return StyleSheet.flatten(screen.getByTestId("plus-hero").props.style).boxShadow !== undefined;
}

describe("PlusHero", () => {
  it("says what Plus adds and goes to the plans, with no price", async () => {
    const onGet = jest.fn();
    await show({ ...states.onFree, onGet });
    expect(screen.getByRole("header", { name: "Flump Plus" })).toBeOnTheScreen();
    expect(
      screen.getByText(/^Add your own charts to Home, keep up to 100 plans/),
    ).toBeOnTheScreen();
    expect(screen.queryByText(/£4|£44|14 days/)).toBeNull();
    await fireEvent.press(screen.getByRole("button", { name: "Get Flump Plus" }));
    expect(onGet).toHaveBeenCalledTimes(1);
  });

  it("offers nothing to somebody who has Plus", async () => {
    await show(states.onPlus);
    expect(screen.queryByRole("button", { name: "Get Flump Plus" })).toBeNull();
  });

  it("draws no chart while Home charts are off", async () => {
    await show(states.noCharts);
    expect(screen.queryByTestId("home-chart-plus-ownAndOwe")).toBeNull();
  });

  it("drops its shadow when too tall for iOS to draw one, and takes it back", async () => {
    await show(states.onFree);
    expect(await isShadowedAt(TALLEST_SHADOWED)).toBe(true);
    expect(await isShadowedAt(TALLEST_SHADOWED + 1)).toBe(false);
    expect(await isShadowedAt(900)).toBe(true);
  });

  it("holds at 200% text", async () => {
    await expectHoldsAtDoubleText(<PlusHero {...states.onFree} />);
  });
});
