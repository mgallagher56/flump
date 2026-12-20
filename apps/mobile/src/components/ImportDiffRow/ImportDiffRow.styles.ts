import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: {
      gap: theme.spacing["1"],
      paddingVertical: theme.spacing["density.rowPadY"],
      borderTopWidth: 1,
      borderTopColor: theme.colors["border.subtle"],
    },
    // The two figures wrap onto their own lines at large text.
    figures: { gap: theme.spacing["1"] },
  });
