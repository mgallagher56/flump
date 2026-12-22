import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** Home's own layout: the rest is its components'. */
export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    /** A row's card as tall as its grid row on a wide page, so two side by side end on one line. */
    fillCell: { flexGrow: 1 },
    /** The hero's two links share a line where they fit, so the next figures sit higher. */
    heroLinks: { flexDirection: "row", flexWrap: "wrap", columnGap: theme.spacing["6"] },
  });
