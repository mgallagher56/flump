import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { alignSelf: "stretch", gap: theme.spacing["3"] },
    total: {
      flexDirection: "row",
      alignItems: "center",
      gap: theme.spacing["3"],
      // In line with the rows: nothing within 16 points of the card's edge.
      paddingHorizontal: theme.spacing["4"],
      paddingVertical: theme.spacing["density.rowPadY"],
      borderTopWidth: 1,
      borderTopColor: theme.colors["border.subtle"],
    },
    totalLabel: { flex: 1 },
  });
