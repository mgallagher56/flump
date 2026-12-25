import { dark, light, spacing, textStyles } from "@flump/tokens/native";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Dimensions, View } from "react-native";
import { phoneReducesMotion, renderInMotion, styleNow } from "../../testing/motion";
import { viewStyle } from "../../testing/styles";
import { resetPlayed } from "../../theme/entrance";
import { HideAmountsContext } from "../../theme/hideAmounts";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { hitBounds, NetWorthTrendBars } from "./NetWorthTrendBars";
import { netWorthTrendBarsStates } from "./NetWorthTrendBars.states";
import { TREND_FILL_MAX_WIDTH, trendFillHeight } from "./NetWorthTrendBars.styles";

const hidden = { includeHiddenElements: true } as const;

afterEach(() => {
  jest.restoreAllMocks();
});
/** How react-native-svg holds a fill: the colour as an ARGB number. */
const paint = (hex: string) => ({
  type: 0,
  payload: (0xff_00_00_00 | Number.parseInt(hex.slice(1), 16)) >>> 0,
});
const props = (testID: string) => screen.getByTestId(testID, hidden).props;
const box = (testID: string) => {
  const p = props(testID);
  return [p.x, p.y, p.width, p.height].map(Number);
};

async function draw(
  name: keyof typeof netWorthTrendBarsStates,
  scheme: "light" | "dark" = "light",
) {
  await render(
    <ThemeProvider scheme={scheme}>
      <NetWorthTrendBars {...netWorthTrendBarsStates[name]} />
    </ThemeProvider>,
  );
}

/*
 * Web's geometry: a 280 by 100 drawing, plot from y 10 to the baseline at 92 (82 high), 18 wide
 * bars, slot centres 12 + i x (280 - 36) / (n - 1), one slot alone at 280 - 24 = 256.
 */
/** Lays the drawing out 280 points wide (one point per drawing unit), then taps at `x`. */
const tapAt = async (x: number) => {
  await fireEvent(screen.getByTestId("net-worth-trend-drawing", hidden), "layout", {
    nativeEvent: { layout: { width: 280, height: 76 } },
  });
  await fireEvent.press(screen.getByTestId("net-worth-trend-touch", hidden), {
    nativeEvent: { locationX: x },
  });
};
const readout = () => screen.queryByTestId("net-worth-trend-readout", hidden);

describe("NetWorthTrendBars", () => {
  it.each([
    ["sevenMonths", { translateY: expect.any(Number) }],
    ["belowZero", { translateX: expect.any(Number) }],
  ] as const)(
    "%s draws in once: up from the baseline, or across a zero line",
    async (name, move) => {
      resetPlayed();
      phoneReducesMotion(false);
      await renderInMotion(
        <NetWorthTrendBars {...netWorthTrendBarsStates[name]} drawOnce="home" />,
      );
      expect(styleNow("net-worth-trend-draw").transform).toEqual([move]);
    },
  );

  it("fits a rising run from a 30% floor to the top, the latest in the hero figure's ink", async () => {
    await draw("sevenMonths");
    // April is the lowest month: 30% of 82 = 24.6 high, so its top is 92 - 24.6 = 67.4; slot 0
    // centres at 12, so x = 12 - 9 = 3.
    expect(box("net-worth-trend-bar-2026-04")).toEqual([3, 67.4, 18, 24.6]);
    // October is the highest: the full 82, from y 10; slot 6 centres at 12 + 6 x 244 / 6 = 256.
    expect(box("net-worth-trend-bar-2026-10")).toEqual([247, 10, 18, 82]);
    expect(props("net-worth-trend-bar-2026-10").fill).toEqual(
      paint(light.colors["text.heroFigure"]),
    );
    expect(Number(props("net-worth-trend-bar-2026-10").fillOpacity)).toBe(1);
    expect(props("net-worth-trend-bar-2026-04").fill).toEqual(paint(light.colors["text.onHero"]));
    expect(Number(props("net-worth-trend-bar-2026-04").fillOpacity)).toBe(0.6);
    expect(Number(props("net-worth-trend-bar-2026-10").rx)).toBe(7);
  });

  it("draws one month alone, level at 60%, near the right", async () => {
    await draw("oneMonth");
    // 60% of 82 = 49.2 high, top 92 - 49.2 = 42.8; one slot centres at 256, x = 247.
    expect(box("net-worth-trend-bar-2026-10")).toEqual([247, 42.8, 18, 49.2]);
  });

  it("holds a spread under £100 level, every bar at 60%", async () => {
    await draw("level");
    // 40,000 to 40,080 is £80 apart, under the £100 level rule: each bar 49.2 high.
    for (const month of ["2026-08", "2026-09", "2026-10"]) {
      expect(box(`net-worth-trend-bar-${month}`)[3]).toBe(49.2);
    }
  });

  it("draws one quiet dot on the baseline for each missed month", async () => {
    await draw("withBreak");
    // April, then May, June and July missed (three dots), then August and September: 6 slots.
    // Slot centres 12 + i x 244 / 5: the dots at 60.8, 109.6 and 158.4, on y 92 - 2 = 90.
    for (const [i, cx] of [
      [1, 60.8],
      [2, 109.6],
      [3, 158.4],
    ] as const) {
      expect([
        Number(props(`net-worth-trend-gap-${i}`).cx),
        Number(props(`net-worth-trend-gap-${i}`).cy),
      ]).toEqual([cx, 90]);
    }
    expect(screen.queryByTestId("net-worth-trend-gap-4", hidden)).toBeNull();
  });

  it("runs bars from a drawn zero line on one scale when a month is below zero", async () => {
    await draw("belowZero", "dark");
    // From -3,000 to 2,000 is 5,000: the zero line 2,000 / 5,000 = 40% down, y 10 + 32.8 = 42.8.
    expect(Number(props("net-worth-trend-zero").y1)).toBe(42.8);
    // August, -3,000, hangs 60% (49.2) from the zero line; October, 2,000, rises 40% (32.8) to y 10.
    expect(box("net-worth-trend-bar-2026-08")).toEqual([3, 42.8, 18, 49.2]);
    expect(box("net-worth-trend-bar-2026-10")).toEqual([247, 10, 18, 32.8]);
    // The same quiet ink as a month above zero: a fall has no colour of its own.
    expect(props("net-worth-trend-bar-2026-08").fill).toEqual(paint(dark.colors["text.onHero"]));
  });

  it("is hidden from screen readers, which hear the check-ins and the gaps as a list", async () => {
    await draw("withBreak");
    expect(screen.getByTestId("net-worth-trend").props.accessibilityRole).toBe("image");
    expect(screen.getByTestId("net-worth-trend").props.accessibilityLabel).toBe(
      "Net worth at your last 3 monthly check-ins, oldest first. April 2026: £3,000. No check-ins from May 2026 to July 2026. August 2026: £3,500. September 2026, the latest: £4,000.",
    );
  });

  it("adds today's figure after the check-ins when this month has none (G8)", async () => {
    await draw("withToday");
    expect(screen.getByTestId("net-worth-trend").props.accessibilityLabel).toBe(
      "Net worth at your last 2 monthly check-ins, oldest first. September 2026: £51,780. October 2026: £52,100. Today: £52,400.",
    );
    // Today's bar is the latest; October is drawn quiet.
    expect(props("net-worth-trend-bar-2026-11").fill).toEqual(
      paint(light.colors["text.heroFigure"]),
    );
    expect(props("net-worth-trend-bar-2026-10").fill).toEqual(paint(light.colors["text.onHero"]));
  });

  it("speaks one check-in in the singular and a negative month with minus", async () => {
    await draw("oneMonth");
    expect(screen.getByTestId("net-worth-trend").props.accessibilityLabel).toBe(
      "Net worth at your latest monthly check-in. October 2026, the latest: £4,000.",
    );
    await screen.unmount();
    await draw("belowZero");
    expect(screen.getByTestId("net-worth-trend").props.accessibilityLabel).toContain(
      "August 2026: minus £3,000",
    );
  });

  describe("a tap on a bar names its month and figure (C8)", () => {
    it("shows the tapped month under the bars at full ink, and clears on a second tap", async () => {
      await draw("sevenMonths");
      expect(readout()).toBeNull();
      // Seven slots, step 244 / 6 = 40.67: June centres at 12 + 2 x 40.67 = 93.33.
      await tapAt(93);
      expect(readout()).toHaveTextContent("June 2026: £50,100");
      expect(Number(props("net-worth-trend-bar-2026-06").fillOpacity)).toBe(1);
      expect(Number(props("net-worth-trend-bar-2026-05").fillOpacity)).toBe(0.6);
      // Another bar moves the readout.
      await tapAt(256);
      expect(readout()).toHaveTextContent("October 2026: £52,100");
      expect(Number(props("net-worth-trend-bar-2026-06").fillOpacity)).toBe(0.6);
      await tapAt(256);
      expect(readout()).toBeNull();
    });

    it("reads today's bar as Today", async () => {
      await draw("withToday");
      await tapAt(270);
      expect(readout()).toHaveTextContent("Today: £52,400");
    });

    it("gives a missed month's room to the bars either side", async () => {
      await draw("withBreak");
      // Slots: April 12, three dots, August 207.2, September 256. April reaches halfway to August:
      // (12 + 207.2) / 2 = 109.6, so a tap at 100 (over the dots) is April and 120 is August.
      await tapAt(100);
      expect(readout()).toHaveTextContent("April 2026: £3,000");
      await tapAt(120);
      expect(readout()).toHaveTextContent("August 2026: £3,500");
    });

    it("shows the month with the mask where amounts are hidden", async () => {
      await render(
        <ThemeProvider scheme="light">
          <HideAmountsContext.Provider value={{ hidden: true }}>
            <NetWorthTrendBars {...netWorthTrendBarsStates.sevenMonths} />
          </HideAmountsContext.Provider>
        </ThemeProvider>,
      );
      await tapAt(256);
      expect(readout()).toHaveTextContent("October 2026: £••••");
    });

    it("splits the width halfway between bars, half a step past each end", () => {
      // 3 slots, step 122: centres 12, 134, 256.
      const [a, b, c] = netWorthTrendBarsStates.belowZero.trend.bars;
      expect(hitBounds([a ?? null, b ?? null, c ?? null])).toEqual([
        { month: "2026-08", left: -49, right: 73 },
        { month: "2026-09", left: 73, right: 195 },
        { month: "2026-10", left: 195, right: 317 },
      ]);
    });

    it("gives one bar alone the whole width", async () => {
      await draw("oneMonth");
      // The bar centres at 256; a tap at the far left still reads it.
      await tapAt(5);
      expect(readout()).toHaveTextContent("October 2026: £4,000");
    });

    it("filling a wide box: the drawing scales up in proportion, and the taps with it", async () => {
      await draw("fill");
      // The whole drawing at most 112 high: 112 x 280 / 100 = 313.6 wide, its height following
      // the drawing's 2.8 proportion, so the viewBox is never letterboxed.
      expect(viewStyle(props("net-worth-trend").style)).toMatchObject({
        width: "100%",
        maxWidth: 313.6,
      });
      expect(viewStyle(props("net-worth-trend-drawing").style)).toMatchObject({
        width: "100%",
        aspectRatio: 2.8,
      });
      // Laid out 313.6 wide: 1.12 points a unit. June (centre 93.33) runs to July's share, which
      // starts halfway to July's centre: (93.33 + 134) / 2 = 113.67 units.
      await fireEvent(screen.getByTestId("net-worth-trend-drawing", hidden), "layout", {
        nativeEvent: { layout: { width: 313.6, height: 112 } },
      });
      // 126 points / 1.12 = 112.5 units: still June (June runs to 113.67 units). Unscaled, 126
      // units would be July.
      await fireEvent.press(screen.getByTestId("net-worth-trend-touch", hidden), {
        nativeEvent: { locationX: 126 },
      });
      expect(readout()).toHaveTextContent("June 2026: £50,100");
      // 128 points / 1.12 = 114.3 units: July.
      await fireEvent.press(screen.getByTestId("net-worth-trend-touch", hidden), {
        nativeEvent: { locationX: 128 },
      });
      expect(readout()).toHaveTextContent("July 2026: £50,900");
      expect(viewStyle(readout()?.props.style)).toMatchObject({ width: "100%" });
    });

    it("filling, the readout's line is kept before any tap, one line that shrinks to fit", async () => {
      // The normal text size (Jest's window reads 2).
      jest
        .spyOn(Dimensions, "get")
        .mockReturnValue({ width: 1024, height: 768, scale: 2, fontScale: 1 });
      await draw("fill");
      // Before a tap: the line held by a no-break space, so a tap never adds a line.
      const kept = screen.getByTestId("net-worth-trend-readout-kept", hidden);
      expect(kept.props.children).toBe("\u00a0");
      expect(kept.props.numberOfLines).toBe(1);
      expect(kept.props.adjustsFontSizeToFit).toBe(true);
      // At the normal text size it never shrinks below it.
      expect(kept.props.minimumFontScale).toBe(1);
      const style = viewStyle(kept.props.style);
      await fireEvent(screen.getByTestId("net-worth-trend-drawing", hidden), "layout", {
        nativeEvent: { layout: { width: 313.6, height: 112 } },
      });
      await fireEvent.press(screen.getByTestId("net-worth-trend-touch", hidden), {
        nativeEvent: { locationX: 300 },
      });
      const shown = screen.getByTestId("net-worth-trend-readout", hidden);
      expect(shown).toHaveTextContent("October 2026: £52,100");
      expect(shown.props.numberOfLines).toBe(1);
      expect(viewStyle(shown.props.style)).toEqual(style);
      expect(screen.queryByTestId("net-worth-trend-readout-kept", hidden)).toBeNull();
    });

    it("filling at 200% text, the readout may shrink to the normal size, never under it", async () => {
      await render(
        <ThemeProvider scheme="light" textScale={2}>
          <NetWorthTrendBars {...netWorthTrendBarsStates.fill} />
        </ThemeProvider>,
      );
      expect(props("net-worth-trend-readout-kept").minimumFontScale).toBe(0.5);
    });

    it("trendFillHeight is the filling drawing's height: the plot in proportion, then the readout's line", () => {
      const theme = { spacing, textStyles, textScale: 1 };
      // Beside the figure at 840: the aside is 40% of 718, 287.2 wide: 287.2 / 2.8 = 102.57, then
      // 4 above the readout's 16.8 point line.
      expect(trendFillHeight(theme, 287.2, 1)).toBe(123.37);
      // From 313.6 wide the plot stops at 112.
      expect(trendFillHeight(theme, TREND_FILL_MAX_WIDTH, 1)).toBe(132.8);
      expect(trendFillHeight(theme, 902, 1)).toBe(132.8);
      // The readout's line grows with the text size: 16.8 x 1.3 = 21.84.
      expect(trendFillHeight(theme, 902, 1.3)).toBe(137.84);
      // A gallery preview's own scale wins over the phone's.
      expect(trendFillHeight({ ...theme, textScale: 1.3 }, 902, 2)).toBe(137.84);
    });

    it("left off, 76 points high with the bars spread over the box's whole width", async () => {
      await draw("sevenMonths");
      expect(viewStyle(props("net-worth-trend-drawing").style)).toMatchObject({
        width: "100%",
        height: 76,
      });
      await fireEvent(screen.getByTestId("net-worth-trend-drawing", hidden), "layout", {
        nativeEvent: { layout: { width: 304, height: 76 } },
      });
      // 304 points at 0.76 a unit is 400 units. April's centre is 12; October's 400 - 24 = 376.
      expect(props("net-worth-trend-zero").x2).toBe(400);
      expect(box("net-worth-trend-bar-2026-04")[0]).toBe(3);
      expect(box("net-worth-trend-bar-2026-10")[0]).toBe(367);
      expect(box("net-worth-trend-bar-2026-10")[2]).toBe(18);
      // Slots are (400 - 36) / 6 = 60.67 units apart, so October's share starts at 345.67 units,
      // 262.7 points.
      await fireEvent.press(screen.getByTestId("net-worth-trend-touch", hidden), {
        nativeEvent: { locationX: 262 },
      });
      expect(readout()).toHaveTextContent("September 2026: £51,780");
      await fireEvent.press(screen.getByTestId("net-worth-trend-touch", hidden), {
        nativeEvent: { locationX: 264 },
      });
      expect(readout()).toHaveTextContent("October 2026: £52,100");
      expect(viewStyle(props("net-worth-trend").style)).toEqual({ alignSelf: "stretch" });
    });

    it("is spread from its first drawing, with no layout reported", async () => {
      Object.assign(View.prototype, { getBoundingClientRect: () => ({ width: 304 }) });
      try {
        await draw("sevenMonths");
        // 304 points at 0.76 a unit is 400 units; October's bar starts at 400 - 24 - 9 = 367.
        expect(props("net-worth-trend-zero").x2).toBe(400);
        expect(box("net-worth-trend-bar-2026-10")[0]).toBe(367);
      } finally {
        Reflect.deleteProperty(View.prototype, "getBoundingClientRect");
      }
    });

    it("is one touch the screen reader passes by", async () => {
      await draw("sevenMonths");
      expect(props("net-worth-trend-touch").accessible).toBe(false);
    });
  });
});
