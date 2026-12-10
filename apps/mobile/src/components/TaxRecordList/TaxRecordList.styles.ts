import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["2"] },
    // At least the 48 point target, 16 points in from the card's edge (W1).
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: theme.spacing["3"],
      minHeight: theme.sizes["control.lg"],
      paddingHorizontal: theme.spacing["4"],
      paddingVertical: theme.spacing["density.rowPadY"],
    },
    divided: { borderTopWidth: 1, borderTopColor: theme.colors["border.subtle"] },
    pressed: { backgroundColor: theme.colors["surface.subtle"] },
    // The name and category wrap at large text rather than clip.
    label: { flex: 1, gap: theme.spacing["1"] },
    amount: { alignItems: "flex-end" },
    // At large text: the seal and chevron sit level with the name; the amount goes under it.
    rowStacked: { alignItems: "flex-start" },
    amountStacked: { alignItems: "flex-start", paddingTop: theme.spacing["1"] },
  });
