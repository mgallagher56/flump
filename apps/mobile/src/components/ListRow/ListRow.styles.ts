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
      borderRadius: theme.radii.card,
    },
    // At large text the label stacks below the icon and chevron so it takes the full row width.
    rowStacked: {
      flexDirection: "column",
      alignItems: "stretch",
      gap: theme.spacing["2"],
    },
    headerRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: theme.spacing["3"],
    },
    pressed: { backgroundColor: theme.colors["surface.subtle"] },
    // The label wraps at large text rather than clip.
    label: { flex: 1 },
    labelStacked: { alignSelf: "stretch" },
    end: { marginLeft: "auto" },
  });
