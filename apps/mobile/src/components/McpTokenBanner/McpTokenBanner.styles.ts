import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: {
      alignSelf: "stretch",
      borderWidth: 1,
      borderRadius: theme.radii.card,
      borderColor: theme.colors["status.positive.border"],
      backgroundColor: theme.colors["status.positive.bg"],
      padding: theme.spacing["3"],
      gap: theme.spacing["2"],
    },
    code: {
      alignSelf: "stretch",
      color: theme.colors["text.primary"],
    },
    actions: {
      alignItems: "flex-start",
    },
  });
