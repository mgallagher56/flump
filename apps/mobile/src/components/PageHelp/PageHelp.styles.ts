import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** The header's round button, as the menu and Pause motion buttons beside it. */
export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    button: {
      alignItems: "center",
      justifyContent: "center",
      borderRadius: theme.radii.full,
      padding: theme.spacing["2"],
    },
    pressed: { backgroundColor: theme.colors["surface.subtle"] },
    body: { gap: theme.spacing["4"] },
    top: { flexDirection: "row", alignItems: "center", gap: theme.spacing["2"] },
    title: { flexShrink: 1 },
    close: { marginLeft: "auto" },
  });
