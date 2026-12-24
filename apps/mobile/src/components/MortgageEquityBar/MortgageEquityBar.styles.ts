import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

const HEIGHT = 28;
const SWATCH = 12;

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["4"] },
    stack: { gap: theme.spacing["4"] },
    track: {
      flexDirection: "row",
      gap: 3,
      height: HEIGHT,
      borderRadius: theme.radii.md,
      overflow: "hidden",
    },
    owed: { backgroundColor: theme.colors["chart.series1"] },
    equity: { backgroundColor: theme.colors["chart.other"] },
    row: { flexDirection: "row", alignItems: "center", gap: theme.spacing["3"] },
    facts: { gap: theme.spacing["3"] },
    fact: {
      flex: 1,
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      justifyContent: "space-between",
      columnGap: theme.spacing["3"],
    },
    swatch: { width: SWATCH, height: SWATCH, borderRadius: theme.radii.sm },
  });
