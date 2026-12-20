import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** The drawing's height in points: the phone's line chart's 120 (`ChartFigure`). */
export const FORECAST_HEIGHT = 120;
/** Room round the lines so a marker is never cut off. */
export const INSET = 6;
export const STROKE = 2;
export const MARKER_RADIUS = 3;
/** Web's projection dash. */
export const PROJECTION_DASH = "6 4";
/** The key's line swatch. */
const SWATCH = { width: 20, height: 8 } as const;

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { alignSelf: "stretch", gap: theme.spacing["2"] },
    drawing: { height: FORECAST_HEIGHT, alignSelf: "stretch" },
    key: {
      flexDirection: "row",
      flexWrap: "wrap",
      columnGap: theme.spacing["4"],
      rowGap: theme.spacing["1"],
    },
    keyItem: { flexDirection: "row", alignItems: "center", gap: theme.spacing["2"] },
    swatch: SWATCH,
  });
