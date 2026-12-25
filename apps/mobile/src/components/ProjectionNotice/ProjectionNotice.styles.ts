import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme, firstLine: number) =>
  StyleSheet.create({
    base: {
      alignSelf: "stretch",
      flexDirection: "row",
      alignItems: "flex-start",
      gap: theme.spacing["2"],
      borderTopWidth: 1,
      borderTopColor: theme.colors["border.subtle"],
      paddingTop: theme.spacing["3"],
    },
    // As tall as the first line beside it, so the icon is level with the words.
    icon: { height: firstLine, justifyContent: "center" },
    text: { flex: 1, gap: theme.spacing["2"] },
    line: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      columnGap: theme.spacing["2"],
      rowGap: theme.spacing["1"],
    },
    words: { flexShrink: 1 },
  });
