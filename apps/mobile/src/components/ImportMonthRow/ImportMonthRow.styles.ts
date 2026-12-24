import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";
import { BOX } from "../TickBox/TickBox.styles";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: {
      gap: theme.spacing["1"],
      // Set in under the account it belongs to.
      paddingLeft: theme.spacing["4"],
      borderTopWidth: 1,
      borderTopColor: theme.colors["border.subtle"],
    },
    // In line with the words beside the tick box; wraps at large text.
    figures: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      justifyContent: "space-between",
      paddingLeft: BOX + theme.spacing["3"],
      columnGap: theme.spacing["3"],
      rowGap: theme.spacing["1"],
    },
  });
