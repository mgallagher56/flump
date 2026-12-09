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
    pressed: { backgroundColor: theme.colors["surface.subtle"] },
    // The words wrap at large text rather than clip.
    words: { flex: 1, gap: theme.spacing["1"] },
  });
