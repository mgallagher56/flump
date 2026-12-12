import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** The bar's height in points: web's `ProgressBar` at size `sm`. */
const BAR_HEIGHT = 8;

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    // Grows to its row's height beside a taller card in a wide page's goal grid; no effect stacked.
    base: { gap: theme.spacing["3"], flexGrow: 1 },
    header: { gap: theme.spacing["1"] },
    lines: { gap: theme.spacing["1"] },
    // The fill and the rest share the track by flex, so no width is worked out here.
    track: {
      flexDirection: "row",
      height: BAR_HEIGHT,
      borderRadius: theme.radii.full,
      overflow: "hidden",
      backgroundColor: theme.colors["border.subtle"],
    },
    fill: { backgroundColor: theme.colors.primary },
    actions: { flexDirection: "row", flexWrap: "wrap", gap: theme.spacing["2"] },
  });
