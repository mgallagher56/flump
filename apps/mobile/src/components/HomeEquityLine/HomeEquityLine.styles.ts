import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    // The label and its figure on one line when they fit, the figure under it when not.
    row: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "baseline",
      justifyContent: "space-between",
      columnGap: theme.spacing["3"],
      rowGap: theme.spacing["1"],
      paddingVertical: theme.spacing["2"],
      borderTopWidth: 1,
      borderTopColor: theme.colors["border.subtle"],
    },
  });
