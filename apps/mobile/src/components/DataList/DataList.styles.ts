import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { alignSelf: "stretch", gap: theme.spacing["2"] },
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: theme.spacing["3"],
      paddingHorizontal: theme.spacing["3"],
      paddingVertical: theme.spacing["density.rowPadY"],
    },
    divided: {
      borderTopWidth: 1,
      borderTopColor: theme.colors["border.subtle"],
    },
    // The total row, as web's: a stronger line than the hairline between the rows, semibold words.
    totalRow: { borderTopColor: theme.colors["border.strong"] },
    strong: { fontWeight: "600" },
    // The label wraps by word; the figure beside it keeps its own width, or goes under it at large text.
    label: { flex: 1, gap: theme.spacing["1"] },
    figure: { flexShrink: 0 },
  });
