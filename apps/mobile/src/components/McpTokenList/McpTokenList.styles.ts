import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    list: {
      alignSelf: "stretch",
      borderTopWidth: 1,
      borderTopColor: theme.colors["border.subtle"],
    },
    row: {
      alignSelf: "stretch",
      paddingVertical: theme.spacing["3"],
      gap: theme.spacing["2"],
      borderBottomWidth: 1,
      borderBottomColor: theme.colors["border.subtle"],
    },
    header: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: theme.spacing["2"],
    },
    name: {
      flexShrink: 1,
    },
    prefix: {
      alignSelf: "stretch",
    },
    badges: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: theme.spacing["2"],
    },
    usage: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: theme.spacing["3"],
    },
    action: {
      alignItems: "flex-start",
    },
  });
