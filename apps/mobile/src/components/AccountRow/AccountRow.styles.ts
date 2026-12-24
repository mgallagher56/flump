import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";
import { LARGE_TEXT_SCALE } from "../../theme/useTextScale";

const LINK_ROW_TILE = 40;

export const linkInset = (spacing: Theme["spacing"], textScale: number): number =>
  spacing["4"] +
  Math.round(LINK_ROW_TILE * (textScale >= LARGE_TEXT_SCALE ? 1 : Math.max(textScale, 1))) +
  spacing["3"];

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
