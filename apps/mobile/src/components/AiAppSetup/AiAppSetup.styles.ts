import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    section: {
      alignSelf: "stretch",
      gap: theme.spacing["3"],
    },
    steps: {
      gap: theme.spacing["3"],
    },
    stepRow: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: theme.spacing["2"],
    },
    stepBody: {
      flex: 1,
      gap: theme.spacing["2"],
    },
    boxes: {
      alignSelf: "stretch",
      gap: theme.spacing["3"],
      paddingTop: theme.spacing["3"],
      borderTopWidth: 1,
      borderTopColor: theme.colors["border.subtle"],
    },
    box: {
      alignSelf: "stretch",
      gap: theme.spacing["1"],
    },
    // The text on its own full-width line, Copy beneath it: a long unbroken address wraps inside
    // the card at 200% text and 320 points instead of pushing past its edge.
    copy: {
      alignSelf: "stretch",
      alignItems: "flex-start",
      gap: theme.spacing["2"],
    },
    copyText: {
      alignSelf: "stretch",
    },
    link: {
      alignItems: "flex-start",
    },
    lines: {
      gap: theme.spacing["2"],
      paddingTop: theme.spacing["2"],
    },
  });
