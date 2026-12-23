import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { alignSelf: "stretch", gap: theme.spacing["3"] },
    // The rows and the total with no gap between them (web's DataList rows touch).
    rows: { gap: theme.spacing["0"] },
    // Web's dataListRow line: 1px of border.subtle between rows.
    divided: { borderTopWidth: 1, borderTopColor: theme.colors["border.subtle"] },
    total: {
      // In line with the rows: nothing within 16 points of the card's edge.
      paddingHorizontal: theme.spacing["4"],
      paddingVertical: theme.spacing["density.rowPadY"],
      borderTopWidth: 1,
      borderTopColor: theme.colors["border.subtle"],
    },
    totalLabel: { flex: 1 },
    totalLine: { flexDirection: "row", alignItems: "center", gap: theme.spacing["3"] },
    // Large text: the figure under its label, as in the rows above, so neither squeezes the other.
    totalStacked: { gap: theme.spacing["1"] },
    // With a working the row's padding and rule go round the line and its button together.
    totalWithWorking: {
      paddingHorizontal: theme.spacing["4"],
      paddingVertical: theme.spacing["density.rowPadY"],
      borderTopWidth: 1,
      borderTopColor: theme.colors["border.subtle"],
    },
  });
