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
    // In line with the words beside the tick box.
    under: { gap: theme.spacing["1"], paddingLeft: BOX + theme.spacing["3"] },
    // Wraps at large text, so the dates and the total never share a line that is too short.
    figures: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "space-between",
      columnGap: theme.spacing["3"],
      rowGap: theme.spacing["1"],
    },
    outcome: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: theme.spacing["2"],
    },
    show: { alignItems: "flex-start" },
  });
