import { light } from "@flump/tokens/native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Dimensions } from "react-native";
import { viewStyle } from "../../testing/styles";
import { expectHoldsAtDoubleText } from "../../testing/textScale";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { HomeLineGraph } from "./HomeLineGraph";
import type { HomeLineGraphProps } from "./HomeLineGraph";
import { homeLineGraphStates } from "./HomeLineGraph.states";

const HIDDEN = { includeHiddenElements: true };

const draw = async (props: HomeLineGraphProps, width = 280) => {
  await render(
    <ThemeProvider scheme="light">
      <HomeLineGraph {...props} />
    </ThemeProvider>,
  );
  await act(async () =>
    fireEvent(screen.getByTestId("home-line-drawing", HIDDEN), "layout", {
      nativeEvent: { layout: { x: 0, y: 0, width, height: 90 } },
    }),
  );
};
const plot = () => screen.getByTestId("home-line-plot", HIDDEN).props;

describe("HomeLineGraph", () => {
  beforeEach(() =>
    jest
      .spyOn(Dimensions, "get")
      .mockReturnValue({ width: 390, height: 844, scale: 3, fontScale: 1 }),
  );
  afterEach(() => jest.restoreAllMocks());

  it("is one image named by its summary, with the drawing and its labels hidden", async () => {
    await draw(homeLineGraphStates.full);
    const graph = screen.getByRole("image", { name: homeLineGraphStates.full.words.summary });
    expect(graph.props.accessible).toBe(true);
    expect(screen.queryByText("£27.3k")).toBeNull();
    expect(screen.getByText("£27.3k", HIDDEN)).toBeTruthy();
  });

  it("draws recorded months solid and the estimate dotted", async () => {
    await draw(homeLineGraphStates.full);
    expect(screen.getByTestId("home-line-estimate", HIDDEN).props.strokeDasharray).toBeTruthy();
    expect(screen.getByTestId("home-line-recorded", HIDDEN).props.strokeDasharray).toBeFalsy();
  });

  it("leaves out the line it has no months for", async () => {
    await draw(homeLineGraphStates.noHistory);
    expect(screen.queryByTestId("home-line-recorded", HIDDEN)).toBeNull();
    await screen.unmount();
    await draw(homeLineGraphStates.noEstimate);
    expect(screen.queryByTestId("home-line-estimate", HIDDEN)).toBeNull();
  });

  it("the dot is open until this month's check-in is done", async () => {
    const card = (0xff_00_00_00 | Number.parseInt(light.colors["surface.card"].slice(1), 16)) >>> 0;
    await draw(homeLineGraphStates.noHistory);
    expect(screen.getByTestId("home-line-now", HIDDEN).props.fill).toMatchObject({ payload: card });
    await screen.unmount();
    await draw(homeLineGraphStates.full);
    expect(screen.getByTestId("home-line-now", HIDDEN).props.fill).not.toMatchObject({
      payload: card,
    });
  });

  it("is taller on a wider card, up to a limit", async () => {
    const heights: Array<number> = [];
    for (const width of [194, 278, 485, 900, 1200]) {
      await draw(homeLineGraphStates.full, width);
      heights.push(Number(plot().bbHeight));
      await screen.unmount();
    }
    expect(heights).toEqual([68, 68, 105, 114, 114]);
  });

  it.each(Object.entries(homeLineGraphStates))(
    "%s: the whole dot is inside the drawing",
    async (_name, props) => {
      await draw(props);
      const { cx, cy, r, strokeWidth } = screen.getByTestId("home-line-now", HIDDEN).props;
      const reach = Number(r) + Number(strokeWidth) / 2;
      for (const [centre, size] of [
        [Number(cx), Number(plot().bbWidth)],
        [Number(cy), Number(plot().bbHeight)],
      ] as const) {
        expect(centre - reach).toBeGreaterThanOrEqual(0);
        expect(centre + reach).toBeLessThanOrEqual(size);
      }
    },
  );

  it.each([
    ["full", 280, ["Dec 2025", "Now", "Dec 2027"]],
    ["full", 150, ["Dec 2025", "Dec 2027"]],
    ["full", 90, ["Dec 2027"]],
    ["noHistory", 280, ["Now", "Dec 2027"]],
    ["noHistory", 80, ["Dec 2027"]],
    ["noEstimate", 280, ["Dec 2025", "Now"]],
  ] as const)("%s at %i points names %j", async (state, width, months) => {
    await draw(homeLineGraphStates[state], width);
    const shown = ["Dec 2025", "Now", "Dec 2027"].filter(
      (month) => screen.queryByText(month, HIDDEN) !== null,
    );
    expect(shown).toEqual(months);
  });

  it.each([
    [0.5, 87],
    [0.36, 64],
    [0.2, null],
  ])("at 200 points with the dot at %d, Now starts at %j", async (nowAt, left) => {
    const { full } = homeLineGraphStates;
    const recorded = full.line.recorded.map((p) => ({ ...p, x: p.x * 2 * nowAt }));
    await draw({ ...full, line: { ...full.line, recorded } }, 200);
    const label = screen.queryByText("Now", HIDDEN);
    const at = label && viewStyle(label.parent?.props.style).left;
    expect(typeof at === "number" ? Math.round(at) : at).toBe(left);
  });

  it.each(Object.entries(homeLineGraphStates))("%s holds at 200%% text", async (_name, props) => {
    await expectHoldsAtDoubleText(<HomeLineGraph {...props} />);
  });
});
