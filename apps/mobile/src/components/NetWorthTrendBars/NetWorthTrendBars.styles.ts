import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/**
 * Web's plot geometry (A3, Q4, Q6; `NetWorthTrendBars.tsx`): a 280 by 100 drawing whose plot runs
 * from y 10 to the baseline at y 92, 18 wide bars with a 7 radius, 2.5 radius gap dots and a 1.5
 * zero line. Drawn 76 points high (web's 4.75rem), its width in proportion.
 */
export const TREND_VIEW = {
  width: 280,
  height: 100,
  top: 10,
  base: 92,
  barWidth: 18,
  barRadius: 7,
  gapDotRadius: 2.5,
  zeroStroke: 1.5,
} as const;

/** The plot's height in points (web's 4.75rem). The hero's loading state keeps this much room. */
export const TREND_PLOT_HEIGHT = 76;

/** The plot's width in points: the drawing's own proportion at that height. */
const TREND_PLOT_WIDTH = Math.round((TREND_PLOT_HEIGHT * TREND_VIEW.width) / TREND_VIEW.height);

/**
 * With `fill` (beside the hero's figure on a wide page, tablet plan piece 3): the plot takes its
 * box's width, in the drawing's proportion, up to this height. 112 points is 7rem: about half as
 * tall again as the phone's bars, still under the figure's block beside it.
 */
export const TREND_FILL_MAX_HEIGHT = 112;

/** The widest a filling plot runs: 112 high in the drawing's 280 by 100 proportion, 313.6. */
export const TREND_FILL_MAX_WIDTH = (TREND_FILL_MAX_HEIGHT * TREND_VIEW.width) / TREND_VIEW.height;

/**
 * Earlier bars, gap dots and the zero line at 60% of the hero's ink, the latest bar at full
 * strength: web's `MARK_OPACITY`, which clears 3:1 on `surface.hero` in both themes (its
 * working is in web's component).
 */
export const MARK_OPACITY = 0.6;

const round2 = (n: number): number => Math.round(n * 100) / 100;

/** Web's `xFor`: the centre of slot `i` of `n`, one slot sitting near the right. */
export const xFor = (i: number, n: number): number =>
  n === 1 ? TREND_VIEW.width - 24 : round2(12 + (i * (TREND_VIEW.width - 36)) / (n - 1));

/** The marks' two inks: the hero's text for the quiet marks, the hero figure's for the latest. */
export const trendInk = (theme: Theme) => ({
  earlier: theme.colors["text.onHero"],
  latest: theme.colors["text.heroFigure"],
});

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    root: { alignSelf: "stretch" },
    plot: { width: TREND_PLOT_WIDTH, height: TREND_PLOT_HEIGHT, maxWidth: "100%" },
    // The whole drawing is one touch (at least 48 points each way); the tap's x picks the bar.
    touch: { width: "100%", height: "100%" },
    // A line under the bars, ending where they end. In flow, so at large text it wraps and the
    // hero grows rather than drawing over the link below it.
    readout: {
      width: TREND_PLOT_WIDTH,
      maxWidth: "100%",
      marginTop: theme.spacing["1"],
      textAlign: "right",
    },
    // `fill`: the whole drawing (and the readout under it, ending where the bars end) as wide as its
    // box up to `TREND_FILL_MAX_WIDTH`, so a parent that lines its children up at the end puts the
    // bars there. The height follows the drawing's proportion, so the viewBox is never letterboxed
    // and a tap's share of the measured width is its share of the drawing.
    rootFill: { width: "100%", maxWidth: TREND_FILL_MAX_WIDTH },
    plotFill: { width: "100%", aspectRatio: TREND_VIEW.width / TREND_VIEW.height },
    readoutFill: { width: "100%", marginTop: theme.spacing["1"], textAlign: "right" },
  });
