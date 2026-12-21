import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    section: {
      gap: theme.spacing["3"],
    },
    facts: {
      gap: theme.spacing["1"],
    },
    factRow: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: theme.spacing["2"],
    },
    factText: {
      flex: 1,
    },
    notice: {
      gap: theme.spacing["2"],
    },
    actionRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: theme.spacing["3"],
    },
  });
