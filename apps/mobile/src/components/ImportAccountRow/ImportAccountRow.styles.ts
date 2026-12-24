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
    // An account with nothing to tick: its words sit where the ticked ones do.
    plain: {
      gap: theme.spacing["1"],
      paddingTop: theme.spacing["3"],
      paddingLeft: BOX + theme.spacing["3"],
    },
    under: { gap: theme.spacing["2"], paddingLeft: BOX + theme.spacing["3"] },
    // Wraps at large text, so the months and the figures never share a line that is too short.
    figures: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      justifyContent: "space-between",
      columnGap: theme.spacing["3"],
      rowGap: theme.spacing["1"],
    },
    buttons: { flexDirection: "row", flexWrap: "wrap", columnGap: theme.spacing["4"] },
  });
