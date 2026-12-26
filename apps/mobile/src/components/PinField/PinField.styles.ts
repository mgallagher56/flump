import { StyleSheet } from "react-native";
import { CONTROL_BORDER_WIDTH } from "../../theme/borders";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

const DOT = 12;

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { alignSelf: "stretch", maxWidth: 6 * theme.sizes["control.lg"] },
    cells: { flexDirection: "row", gap: theme.spacing["2"] },
    cell: {
      flex: 1,
      height: theme.sizes["control.lg"],
      alignItems: "center",
      justifyContent: "center",
      borderWidth: CONTROL_BORDER_WIDTH,
      borderRadius: theme.radii.lg,
      borderColor: theme.colors["border.input"],
      backgroundColor: theme.colors["surface.subtle"],
      boxShadow: theme.shadows.inputInset,
    },
    next: {
      borderColor: theme.colors["border.focusRing"],
      backgroundColor: theme.colors["surface.card"],
    },
    dot: {
      width: DOT,
      height: DOT,
      borderRadius: DOT / 2,
      backgroundColor: theme.colors["text.primary"],
    },
    input: {
      position: "absolute",
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      color: "transparent",
    },
  });
