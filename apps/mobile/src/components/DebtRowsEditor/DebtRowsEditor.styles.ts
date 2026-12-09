import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["4"] },
    row: {
      gap: theme.spacing["3"],
      paddingTop: theme.spacing["3"],
      borderTopWidth: 1,
      borderTopColor: theme.colors["border.subtle"],
    },
    // Edit and Remove side by side, wrapping onto a second line at large text.
    actions: { flexDirection: "row", flexWrap: "wrap", gap: theme.spacing["2"] },
    add: { alignSelf: "flex-start" },
  });
