import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["4"] },
    result: { gap: theme.spacing["1"] },
    // The figure and "a month" share a line, wrapping under it at 200% text on a narrow phone.
    figure: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "baseline",
      gap: theme.spacing["1"],
    },
  });
