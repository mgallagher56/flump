import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["4"] },
    row: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: theme.spacing["3"],
      paddingVertical: theme.spacing["2"],
    },
    // Large text: Remove goes under the dates, so neither squeezes the other.
    rowStacked: { flexDirection: "column", alignItems: "flex-start" },
    divided: { borderTopWidth: 1, borderTopColor: theme.colors["border.subtle"] },
    rowText: { flexShrink: 1, gap: theme.spacing["1"] },
  });
