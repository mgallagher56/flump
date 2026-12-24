import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";
import { LARGE_TEXT_SCALE } from "../../theme/useTextScale";

/** Law 3: a list over eight rows keeps the rest behind a drawer (web's `VISIBLE_ROWS`). */
export const VISIBLE_ROWS = 8;

const ROW_TILE = 40;

export const linkInset = (spacing: Theme["spacing"], textScale: number): number =>
  spacing["4"] +
  Math.round(ROW_TILE * (textScale >= LARGE_TEXT_SCALE ? 1 : Math.max(textScale, 1))) +
  spacing["3"];

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["3"] },
    payoffLink: {
      marginTop: -theme.spacing["density.rowPadY"],
      paddingRight: theme.spacing["4"],
    },
  });
