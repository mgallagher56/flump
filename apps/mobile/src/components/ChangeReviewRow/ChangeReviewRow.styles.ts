import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";
import { BOX } from "../TickBox/TickBox.styles";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: {
      gap: theme.spacing["1"],
      borderTopWidth: 1,
      borderTopColor: theme.colors["border.subtle"],
    },
    nested: { paddingLeft: theme.spacing["4"] },
    // In line with the words beside the tick box.
    under: { gap: theme.spacing["1"], paddingLeft: BOX + theme.spacing["3"] },
    // Wraps at large text, so a date and an amount never share a line that is too short for both.
    figures: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "space-between",
      columnGap: theme.spacing["3"],
      rowGap: theme.spacing["1"],
    },
    badges: { flexDirection: "row", flexWrap: "wrap", gap: theme.spacing["2"] },
  });
