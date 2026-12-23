import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** The bars' height in points, without the room for the amounts above and below them. */
export const BARS_HEIGHT = 120;
/** The gap between bars as a share of each year's slot. */
export const BAR_GAP_SHARE = 0.4;
/** The widest a bar gets, so two years do not fill a tablet. */
export const MAX_BAR_WIDTH = 120;
/** Room above the bars, and below any under zero, for their amounts at the usual text size. */
export const VALUE_ROOM = 24;
/** With more years than this, only the first and last are named, with their amounts under them. */
export const MAX_YEAR_LABELS = 6;

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { alignSelf: "stretch", gap: theme.spacing["1"] },
    drawing: { height: BARS_HEIGHT, alignSelf: "stretch" },
    years: { flexDirection: "row" },
    year: { flex: 1, alignItems: "center" },
    value: { position: "absolute", alignItems: "center" },
    ends: { flexDirection: "row", justifyContent: "space-between", gap: theme.spacing["2"] },
    end: { flexShrink: 1 },
    lastEnd: { alignItems: "flex-end" },
  });
