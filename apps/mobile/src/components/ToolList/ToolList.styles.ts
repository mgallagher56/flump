import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: theme.spacing["3"],
      paddingHorizontal: theme.spacing["4"],
      paddingVertical: theme.spacing["density.rowPadY"],
    },
    // At large text the tile and chevron sit level with the name, not the middle of a tall row.
    rowStacked: { alignItems: "flex-start" },
    divided: { borderTopWidth: 1, borderTopColor: theme.colors["border.subtle"] },
    pressed: { backgroundColor: theme.colors["surface.hover"] },
    // On a wide page each tool is its own card, as tall as the tallest in its row, the whole card
    // pressable.
    tileCard: { flexGrow: 1 },
    tile: { flexGrow: 1 },
    // The words wrap at large text rather than clip.
    words: { flex: 1, gap: theme.spacing["1"] },
    name: { fontWeight: "600" },
  });
