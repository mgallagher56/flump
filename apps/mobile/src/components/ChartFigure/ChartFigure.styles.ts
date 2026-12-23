import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** The drawing's height in points: about web's chart on a phone, without its axes. */
const CHART_HEIGHT = 120;
/**
 * A growing chart's height (`grow`, a wide page): a quarter of its width, from 120 to 200 points, so
 * a chart in a wide column keeps about web's proportions there (web's 240 tall from `md`).
 */
const GROW_HEIGHT = { share: 0.25, min: CHART_HEIGHT, max: 200 } as const;

/** The drawing's height for its width: the phone's 120, or with `grow` a quarter of the width. */
export function chartHeight(width: number, grow: boolean): number {
  if (!grow) {
    return CHART_HEIGHT;
  }
  return Math.min(
    GROW_HEIGHT.max,
    Math.max(GROW_HEIGHT.min, Math.round(width * GROW_HEIGHT.share)),
  );
}
/** Room round the line so the end marker is never cut off. */
export const CHART_INSET = 6;
export const STROKE = 2;
export const POINT_RADIUS = 4;
/** The ring round a dot, in the surface colour, or an open dot's edge. */
export const DOT_RING = 2;
/** A forecast's line, dashed as web's. */
export const FORECAST_DASH = "6 4";

/** A digit's or pound sign's width as a share of the text size, rounded up (a comma is narrower). */
const FIGURE_CHAR_WIDTH = 0.65;

/** The room the end figure takes, in points, at a text scale: worked out, with no second layout pass to measure it. */
export const endLabelSize = (theme: Theme, label: string, textScale: number) => {
  const { fontSize, lineHeight } = theme.textStyles["label.md"];
  return {
    width: label.length * fontSize * FIGURE_CHAR_WIDTH * textScale,
    height: lineHeight * textScale,
  };
};

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    root: { alignSelf: "stretch", gap: theme.spacing["1"] },
    drawing: { alignSelf: "stretch" },
    ends: { flexDirection: "row", justifyContent: "space-between" },
    /**
     * The end figure sits in the right-hand corner away from the end point (top when the line
     * ends low, bottom when it ends high), so it never covers the line's end. Where the line passes
     * through that corner on its way there, the figure is not over the plot (`meetsLine`).
     */
    endLabelTop: { position: "absolute", top: 0, right: CHART_INSET },
    endLabelBottom: { position: "absolute", bottom: 0, right: CHART_INSET },
    // Large text, or a line through the figure's corner: it takes its own line instead, over a high
    // end or under a low one.
    endLabelBeside: { alignSelf: "flex-end" },
  });
