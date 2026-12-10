import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: theme.spacing["3"],
      // Nothing within 16 points of a card's edge (the illustration card rule, W1).
      paddingHorizontal: theme.spacing["4"],
      paddingVertical: theme.spacing["density.rowPadY"],
    },
    // Stacked at large text: the tile and chevron sit level with the name, not the middle of a tall row.
    rowStacked: { alignItems: "flex-start" },
    // The row hover and pressed layer, translucent so the grained card shows through (as web).
    pressed: { backgroundColor: theme.colors["surface.hover"] },
    // The name and type wrap by word; the figure sits beside them, or under them at large text.
    text: { flex: 1, gap: theme.spacing["1"] },
  });
