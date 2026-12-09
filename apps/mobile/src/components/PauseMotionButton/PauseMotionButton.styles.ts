import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** The header's round button, as the theme button beside it; pressed in (paused) on the mint fill. */
export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    button: {
      alignItems: "center",
      justifyContent: "center",
      borderRadius: theme.radii.full,
      padding: theme.spacing["2"],
    },
    on: { backgroundColor: theme.colors["primary.subtle"] },
    pressed: { backgroundColor: theme.colors["surface.subtle"] },
  });
