import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["2"] },
    row: {
      flexDirection: "row",
      alignItems: "center",
      borderRadius: theme.radii.lg,
      borderWidth: 1,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors["surface.card"],
    },
    lifted: {
      zIndex: 1,
      borderColor: theme.colors.primary,
      boxShadow: theme.shadows.overlay,
    },
    handle: { alignSelf: "stretch" },
    grip: { flexGrow: 1 },
    control: {
      alignSelf: "stretch",
      minWidth: theme.sizes["control.lg"],
      minHeight: theme.sizes["control.lg"],
      alignItems: "center",
      justifyContent: "center",
      borderRadius: theme.radii.lg,
    },
    name: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      gap: theme.spacing["3"],
      minHeight: theme.sizes["control.lg"],
      paddingVertical: theme.spacing["2"],
      borderRadius: theme.radii.lg,
    },
    words: { flexShrink: 1 },
  });
