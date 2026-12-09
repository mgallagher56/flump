import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    // Web's flat line between the fields and the actions: a rule above, no card of its own.
    base: {
      gap: theme.spacing["1"],
      paddingTop: theme.spacing["3"],
      borderTopWidth: 1,
      borderTopColor: theme.colors["border.subtle"],
    },
  });
