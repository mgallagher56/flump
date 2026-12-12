import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** Home's own layout: the rest is its components'. */
export const createStyles = (_theme: Theme) =>
  StyleSheet.create({
    /** A row's card as tall as its grid row on a wide page, so two side by side end on one line. */
    fillCell: { flexGrow: 1 },
  });
