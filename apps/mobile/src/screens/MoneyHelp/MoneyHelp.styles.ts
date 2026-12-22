import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** Web's `MoneyHelpList`: topics apart, entries in one card with a line between them. */
export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    page: { gap: theme.spacing["6"] },
    group: { gap: theme.spacing["3"] },
    entry: { alignItems: "flex-start", gap: theme.spacing["2"] },
    divided: {
      marginTop: theme.spacing["4"],
      paddingTop: theme.spacing["4"],
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors.border,
    },
    link: { alignSelf: "flex-start" },
  });
