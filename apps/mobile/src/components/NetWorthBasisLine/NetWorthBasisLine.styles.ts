import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    // Web's one line: the sentence, then its link inline after it when both fit, under it when not.
    base: {
      maxWidth: "100%",
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      columnGap: theme.spacing["1"],
    },
  });
