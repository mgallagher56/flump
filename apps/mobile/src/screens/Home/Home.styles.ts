import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** Home's own layout: the rest is its components'. */
export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    checkIn: { flexDirection: "row", alignItems: "center", gap: theme.spacing["3"] },
    checkInLarge: { flexDirection: "column", alignItems: "stretch" },
    checkInWords: {
      flexGrow: 1,
      flexShrink: 1,
      flexDirection: "row",
      alignItems: "center",
      gap: theme.spacing["3"],
    },
    checkInLine: { flexShrink: 1 },
    /** The hero's two links share a line where they fit, so the next figures sit higher. */
    heroLinks: { flexDirection: "row", flexWrap: "wrap", columnGap: theme.spacing["6"] },
  });
