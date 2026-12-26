import { StyleSheet } from "react-native";
import { CONTROL_BORDER_WIDTH } from "../../theme/borders";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    box: {
      flexDirection: "row",
      alignItems: "center",
      gap: theme.spacing["2"],
      minHeight: theme.sizes["control.lg"],
      paddingHorizontal: theme.spacing["density.controlPadX"],
      paddingVertical: theme.spacing["density.controlPadY"],
      borderWidth: CONTROL_BORDER_WIDTH,
      borderRadius: theme.radii.lg,
      borderColor: theme.colors["border.input"],
      backgroundColor: theme.colors["surface.card"],
      boxShadow: theme.shadows.inputInset,
    },
    pressed: { backgroundColor: theme.colors["surface.subtle"] },
    label: { flex: 1 },
  });
