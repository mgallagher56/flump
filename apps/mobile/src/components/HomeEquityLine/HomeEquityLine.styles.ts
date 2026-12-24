import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    // The label and its figure on one line when they fit, the figure under it when not.
    line: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "baseline",
      justifyContent: "space-between",
      columnGap: theme.spacing["3"],
      rowGap: theme.spacing["1"],
    },
    ruled: {
      paddingVertical: theme.spacing["2"],
      borderTopWidth: 1,
      borderTopColor: theme.colors["border.subtle"],
    },
    share: { width: "100%" },
  });
