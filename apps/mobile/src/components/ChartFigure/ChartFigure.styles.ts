import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

const HEIGHT = { share: 0.3, min: 120, max: 200 } as const;
const PANEL_SHARE = 0.6;

/** A drawing's height for its width: phones run from 320 to about 600 points wide. */
export const chartHeight = (width: number): number =>
  Math.min(HEIGHT.max, Math.max(HEIGHT.min, Math.round(width * HEIGHT.share)));

/** The same for one of several small panels. */
export const panelHeight = (width: number): number => Math.round(chartHeight(width) * PANEL_SHARE);

/** Room round the line so the end marker is never cut off. */
export const CHART_INSET = 6;
export const STROKE = 2;
export const POINT_RADIUS = 4;
/** The end marker: with its ring, half a point inside `CHART_INSET`, so a rounded edge cannot cut it. */
export const END_RADIUS = 4.5;
/** The ring round a dot, in the surface colour, or an open dot's edge. */
export const DOT_RING = 2;
/** A forecast's line, dashed as web's. */
export const FORECAST_DASH = "6 4";
/** Round ended, so each mark is a dot, as `AccountLineChart`'s estimate. */
export const FORECAST_DOTS = "0.1 6";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    root: { alignSelf: "stretch", gap: theme.spacing["1"] },
    ends: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "space-between",
      columnGap: theme.spacing["2"],
    },
    /** Under the line's end on a row of its own too, where large text wraps it. */
    lastEnd: { marginLeft: "auto" },
    endLabel: { position: "absolute", right: 0 },
  });
