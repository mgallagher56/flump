import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["4"] },
    stack: { gap: theme.spacing["4"] },
    row: {
      gap: theme.spacing["2"],
      paddingVertical: theme.spacing["3"],
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors["border.subtle"],
    },
    actions: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: theme.spacing["2"],
    },
    move: {
      width: theme.sizes["control.lg"],
      height: theme.sizes["control.lg"],
      alignItems: "center",
      justifyContent: "center",
      borderRadius: theme.radii.control,
    },
    inert: { opacity: 0.4 },
    how: { gap: theme.spacing["2"] },
  });
