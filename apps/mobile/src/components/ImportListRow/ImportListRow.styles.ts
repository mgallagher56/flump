import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    // At least the 48 point target, 16 points in from the card's edge.
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: theme.spacing["3"],
      minHeight: theme.sizes["control.lg"],
      paddingHorizontal: theme.spacing["4"],
      paddingVertical: theme.spacing["density.rowPadY"],
    },
    discard: { paddingHorizontal: theme.spacing["4"], paddingBottom: theme.spacing["4"] },
    // The words wrap at large text rather than clip.
    words: { flex: 1, minWidth: 0, gap: theme.spacing["1"] },
  });
