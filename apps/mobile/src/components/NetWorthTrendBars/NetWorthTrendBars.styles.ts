import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/**
 * Web's plot geometry (A3, Q4, Q6; `NetWorthTrendBars.tsx`): a 280 by 100 drawing whose plot runs
 * from y 10 to the baseline at y 92, 18 wide bars with a 7 radius, 2.5 radius gap dots and a 1.5
 * zero line. Drawn 76 points high (web's 4.75rem), its bars spread over the box (`spreadWidth`).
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

const round2 = (n: number): number => Math.round(n * 100) / 100;

/** The plot's height in points (web's 4.75rem). The hero's loading state keeps this much room. */
export const TREND_PLOT_HEIGHT = 76;

/** The drawing's width in its own units, 76 points high in a box this many points wide. */
export const spreadWidth = (boxWidth: number): number =>
  boxWidth > 0 ? round2((boxWidth * TREND_VIEW.height) / TREND_PLOT_HEIGHT) : TREND_VIEW.width;

/**
 * With `fill` (on a wide page, tablet plan piece 3): the plot takes its box's width, in the
 * drawing's proportion, up to this height. 112 points is 7rem: about half as tall again as the
 * phone's bars, still under the figure's block beside it. It is reached only where the box is at
 * least `TREND_FILL_MAX_WIDTH` wide: beside the figure the hero's aside is 40% of its inside, so
 * from a window about 906 points wide (840 is 287.2 wide, 102.6 high); under the figure, at large
 * text, from 840. `trendFillHeight` works the height out for a box, as the loading state needs.
 */
const TREND_FILL_MAX_HEIGHT = 112;

/** The widest a filling plot runs: 112 high in the drawing's 280 by 100 proportion, 313.6. */
export const TREND_FILL_MAX_WIDTH = (TREND_FILL_MAX_HEIGHT * TREND_VIEW.width) / TREND_VIEW.height;

/**
 * The height a filling drawing takes in a box this many points wide: the plot in the drawing's
 * proportion up to `TREND_FILL_MAX_HEIGHT`, then the readout's one line, which `fill` always keeps
 * (see `readoutFill`). The styles below lay it out; this is the same sum in numbers, for the hero's
 * loading state to keep exactly that much room. A gallery preview passes its own text scale.
 */
export function trendFillHeight(
  theme: Pick<Theme, "spacing" | "textStyles" | "textScale">,
  boxWidth: number,
  fontScale: number,
): number {
  const scale = theme.textScale === 1 ? fontScale : theme.textScale;
  const plot =
    (Math.min(Math.max(0, boxWidth), TREND_FILL_MAX_WIDTH) * TREND_VIEW.height) / TREND_VIEW.width;
  return round2(plot + theme.spacing["1"] + theme.textStyles["label.sm"].lineHeight * scale);
}

/**
 * How far the readout may shrink, beside the figure, to stay on its one line: to the normal text
 * size at most, so at large text it is never smaller than at the default size.
 */
export const readoutFitScale = (theme: Pick<Theme, "textScale">, fontScale: number): number =>
  Math.min(1, 1 / (theme.textScale === 1 ? fontScale : theme.textScale));

/**
 * Earlier bars, gap dots and the zero line at 60% of the hero's ink, the latest bar at full
 * strength: web's `MARK_OPACITY`, which clears 3:1 on `surface.hero` in both themes (its
 * working is in web's component).
 */
export const MARK_OPACITY = 0.6;

/** Web's `xFor`: the centre of slot `i` of `n`, one slot sitting near the right. */
export const xFor = (i: number, n: number, width: number = TREND_VIEW.width): number =>
  n === 1 ? width - 24 : round2(12 + (i * (width - 36)) / (n - 1));

/** The marks' two inks: the hero's text for the quiet marks, the hero figure's for the latest. */
export const trendInk = (theme: Theme) => ({
  earlier: theme.colors["text.onHero"],
  latest: theme.colors["text.heroFigure"],
});

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    root: { alignSelf: "stretch" },
    plot: { width: "100%", height: TREND_PLOT_HEIGHT },
    // The whole drawing is one touch (at least 48 points each way); the tap's x picks the bar.
    touch: { width: "100%", height: "100%" },
    // A line under the bars, ending where they end. In flow, so at large text it wraps and the
    // hero grows rather than drawing over the link below it.
    readout: {
      width: "100%",
      marginTop: theme.spacing["1"],
      textAlign: "right",
    },
    // `fill`: the whole drawing (and the readout under it, ending where the bars end) as wide as its
    // box up to `TREND_FILL_MAX_WIDTH`, so a parent that lines its children up at the end puts the
    // bars there. The height follows the drawing's proportion, so the viewBox is never letterboxed
    // and a tap's share of the measured width is its share of the drawing.
    rootFill: { width: "100%", maxWidth: TREND_FILL_MAX_WIDTH },
    plotFill: { width: "100%", aspectRatio: TREND_VIEW.width / TREND_VIEW.height },
    // The readout's line is always kept with `fill`, empty until a tap, and holds one line (shrinking
    // to fit): beside the figure the hero's body sits its boxes on the bottom edge, so a line that
    // came and went would move the figure on every tap.
    readoutFill: { width: "100%", marginTop: theme.spacing["1"], textAlign: "right" },
  });
