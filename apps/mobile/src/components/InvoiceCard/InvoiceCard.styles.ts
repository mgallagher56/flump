import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["3"] },
    headerRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      justifyContent: "space-between",
      gap: theme.spacing["2"],
    },
    title: { flexShrink: 1 },
    totals: { gap: theme.spacing["2"] },
    /** Label and figure on one line, wrapping under each other at large text. */
    totalRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "baseline",
      justifyContent: "space-between",
      gap: theme.spacing["2"],
    },
    /** A wide page's grid cell: the label over the figure, as web's totals. */
    totalCell: { gap: theme.spacing["1"] },
    /** Hours and money line up in columns (AGENTS.md section 2). */
    figure: { fontVariant: ["tabular-nums"] },
    actions: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: theme.spacing["2"],
    },
    sync: { gap: theme.spacing["2"], flexBasis: "100%" },
  });
