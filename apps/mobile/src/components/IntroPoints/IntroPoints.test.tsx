import { SECTION_INTRO_COPY, TOUR_AREA_COPY } from "@flump/copy/intro";
import { radii } from "@flump/tokens/native";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Text } from "react-native";
import { viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { IntroPoints } from "./IntroPoints";
import { introPointsStates } from "./IntroPoints.states";

const HIDDEN = { includeHiddenElements: true } as const;

describe("IntroPoints", () => {
  it("names the area in a chip, reads the heading as a heading and lists each point", async () => {
    await render(
      <ThemeProvider scheme="light">
        <IntroPoints {...introPointsStates.tourArea} />
      </ThemeProvider>,
    );
    expect(screen.getByTestId("intro-points-chip")).toHaveTextContent(TOUR_AREA_COPY.budget.area);
    expect(screen.getByRole("header", { name: TOUR_AREA_COPY.budget.heading })).toBeOnTheScreen();
    for (const point of TOUR_AREA_COPY.budget.points) {
      expect(screen.getByText(point)).toBeOnTheScreen();
    }
  });

  it.each([
    [1.4, radii.full],
    [1.5, radii.xl],
  ])("at %s times text the area chip's corners are %s", async (scale, radius) => {
    await render(
      <ThemeProvider scheme="light" textScale={scale}>
        <IntroPoints {...introPointsStates.tourArea} />
      </ThemeProvider>,
    );
    const chip = screen.getByTestId("intro-points-chip");
    expect(viewStyle(chip.props.style).borderRadius).toBe(radius);
  });

  it("sizes each tick's box to its point's first drawn line", async () => {
    await render(
      <ThemeProvider scheme="light">
        <IntroPoints {...introPointsStates.tourArea} />
      </ThemeProvider>,
    );
    const point = TOUR_AREA_COPY.budget.points[0];
    await fireEvent(screen.getByText(point), "textLayout", {
      nativeEvent: { lines: [{ height: 31 }, { height: 31 }] },
    });
    expect(screen.getByText(point).parent?.children[0]).toHaveStyle({ height: 31 });
  });

  it("draws no chip without one", async () => {
    await render(
      <ThemeProvider scheme="light">
        <IntroPoints {...introPointsStates.sectionIntro} />
      </ThemeProvider>,
    );
    expect(screen.queryByTestId("intro-points-chip")).toBeNull();
    expect(screen.getByRole("header", { name: SECTION_INTRO_COPY.tax.heading })).toBeOnTheScreen();
  });

  it("keeps the heading from screen readers where the sheet's title already says it", async () => {
    await render(
      <ThemeProvider scheme="light">
        <IntroPoints {...introPointsStates.hiddenHeading} />
      </ThemeProvider>,
    );
    expect(screen.queryByRole("header")).toBeNull();
    expect(screen.queryByText(SECTION_INTRO_COPY.tax.heading)).toBeNull();
    expect(screen.getByText(SECTION_INTRO_COPY.tax.heading, HIDDEN)).toBeOnTheScreen();
    // The points are still read.
    expect(screen.getByText(SECTION_INTRO_COPY.tax.points[0])).toBeOnTheScreen();
  });

  it("puts what comes before above the chip", async () => {
    await render(
      <ThemeProvider scheme="light">
        <IntroPoints {...introPointsStates.tourArea} before={<Text>Step 2 of 7</Text>} />
      </ThemeProvider>,
    );
    const root = screen.getByTestId("intro-points");
    expect(root.children[0]).toBe(screen.getByText("Step 2 of 7"));
  });

  it.each(Object.entries(introPointsStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<IntroPoints {...props} />);
  });
});
