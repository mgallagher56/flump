import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** The drawing's height in points: the phone's line chart's 120 (`ChartFigure`). */
export const BARS_HEIGHT = 120;
/** The gap between bars as a share of each month's slot. */
export const BAR_GAP_SHARE = 0.3;
/** Web's bars: a recorded month nearly solid, a carried month lighter with a dashed edge. */
export const RECORDED_FILL_OPACITY = 0.85;
export const CARRIED_BAR = { fillOpacity: 0.3, dash: "4 3", strokeWidth: 1.5 } as const;
/** The key's swatch, a small square as web's area swatch. */
const SWATCH = 12;

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { alignSelf: "stretch", gap: theme.spacing["2"] },
    drawing: { height: BARS_HEIGHT, alignSelf: "stretch" },
    key: {
      flexDirection: "row",
      flexWrap: "wrap",
      columnGap: theme.spacing["4"],
      rowGap: theme.spacing["1"],
    },
    keyItem: { flexDirection: "row", alignItems: "center", gap: theme.spacing["2"] },
    swatch: { width: SWATCH, height: SWATCH, borderRadius: theme.radii.sm },
  });
