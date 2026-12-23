import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** A panel's drawing in points: web's on a phone. */
export const PANEL_HEIGHT = 72;
/** The name's swatch, a small square as web's. */
const SWATCH = 10;

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { alignSelf: "stretch", gap: theme.spacing["6"] },
    panel: { gap: theme.spacing["1"] },
    head: { gap: theme.spacing["1"] },
    name: { flexDirection: "row", alignItems: "center", gap: theme.spacing["2"] },
    amounts: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "baseline",
      columnGap: theme.spacing["2"],
    },
    swatch: { width: SWATCH, height: SWATCH, borderRadius: theme.radii.sm },
    /** The baseline the line sits over, as web's. */
    drawing: {
      height: PANEL_HEIGHT,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.colors["chart.grid"],
    },
  });
