import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["4"] },
    summary: { gap: theme.spacing["2"] },
    totals: {
      gap: theme.spacing["2"],
      paddingVertical: theme.spacing["3"],
      borderTopWidth: 1,
      borderBottomWidth: 1,
      borderColor: theme.colors["border.subtle"],
    },
    /** Label and figure on one line, wrapping under each other at large text. */
    totalRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "baseline",
      justifyContent: "space-between",
      gap: theme.spacing["2"],
    },
    /** Totals line up in columns (AGENTS.md section 2). */
    figure: { fontVariant: ["tabular-nums"] },
    actions: { gap: theme.spacing["2"] },
  });
