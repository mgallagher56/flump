import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** Law 3: a list over eight rows keeps the rest behind a drawer (web's `VISIBLE_ROWS`). */
export const VISIBLE_ROWS = 8;

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["3"] },
    payoffLink: {
      marginTop: -theme.spacing["density.rowPadY"],
      paddingRight: theme.spacing["4"],
    },
  });
