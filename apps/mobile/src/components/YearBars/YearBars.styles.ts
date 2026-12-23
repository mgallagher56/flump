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
/** The gap between the two ends' labels, a key of `theme.spacing`. */
export const ENDS_GAP = "2";
/** With more years than this, only the first and last are named, with their amounts under them. */
export const MAX_YEAR_LABELS = 6;

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { alignSelf: "stretch", gap: theme.spacing["1"] },
    drawing: { height: BARS_HEIGHT, alignSelf: "stretch" },
    years: { flexDirection: "row" },
    // Every label takes its slot's whole width and is aligned inside it. A box shrunk to a figure and
    // placed at a part of a point can lose a pixel to Android's rounding, and its last digit wraps.
    year: { flex: 1 },
    value: { position: "absolute" },
    centred: { textAlign: "center" },
    ends: { flexDirection: "row", gap: theme.spacing[ENDS_GAP] },
    // One end under the other, each still on its own bar's side, where large text leaves no room.
    endsStacked: { gap: theme.spacing["2"] },
    end: { flex: 1 },
    right: { textAlign: "right" },
  });
