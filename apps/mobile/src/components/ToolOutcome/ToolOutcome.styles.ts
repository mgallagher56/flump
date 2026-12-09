import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["4"] },
    figure: { gap: theme.spacing["1"] },
    supporting: {
      borderTopWidth: 1,
      borderTopColor: theme.colors["border.subtle"],
      paddingTop: theme.spacing["4"],
    },
  });
