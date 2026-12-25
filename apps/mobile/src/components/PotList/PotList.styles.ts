import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** Law 3: a list over eight rows keeps the rest behind a drawer (web's `VISIBLE_ROWS`). */
export const VISIBLE_ROWS = 8;

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["1"] },
    // The card round the list has its own padding, and so has a row: without this the tile and the
    // arrow sat in from the headings, words and Edit button around them.
    row: { marginHorizontal: -theme.spacing["4"] },
  });
