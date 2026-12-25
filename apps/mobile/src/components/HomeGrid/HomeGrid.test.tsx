import { render, screen, within } from "@testing-library/react-native";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { NARROW_PAGE_LAYOUT, PageLayoutContext } from "../../theme/pageColumn";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { HomeGrid } from "./HomeGrid";
import type { HomeGridProps } from "./HomeGrid";
import { homeGridStates as states } from "./HomeGrid.states";

const draw = (props: HomeGridProps, contentWidth: number, columns: 1 | 2 = 1) =>
  render(
    <ThemeProvider scheme="light">
      <PageLayoutContext.Provider value={{ ...NARROW_PAGE_LAYOUT, contentWidth, columns }}>
        <HomeGrid {...props} />
      </PageLayoutContext.Provider>
    </ThemeProvider>,
  );
/** The cards in each column, in the order read. */
const columns = () =>
  screen.queryAllByTestId("home-grid-column").map((column) =>
    within(column)
      .queryAllByTestId(/^home-card-(first|second|third)$/)
      .map(({ props }) => String(props.testID)),
  );

describe("HomeGrid", () => {
  it("is one column on a phone, in the person's order", async () => {
    await draw(states.wideFirst, 358);
    expect(columns()).toEqual([]);
    expect(
      screen
        .getAllByTestId(/^home-card-(first|second|third)$/)
        .map(({ props }) => String(props.testID)),
    ).toEqual(["home-card-first", "home-card-second", "home-card-third"]);
  });

  it("on a tablet a chart stands beside the two cards after it", async () => {
    await draw(states.mixed, 1400, 2);
    expect(columns()).toEqual([[], ["home-card-first", "home-card-second"]]);
  });

  it("a wide card has a row to itself", async () => {
    await draw(states.wideFirst, 1400, 2);
    expect(columns()).toEqual([["home-card-first"], ["home-card-second"], ["home-card-third"]]);
  });

  it("holds at 200% text", async () => {
    await expectHoldsAtDoubleText(<HomeGrid {...states.mixed} />);
  });
});
