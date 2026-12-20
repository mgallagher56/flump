import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: {
      gap: theme.spacing["3"],
      paddingTop: theme.spacing["3"],
      borderTopWidth: 1,
      borderTopColor: theme.colors["border.subtle"],
    },
  });
