import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    panel: {
      alignSelf: "stretch",
      gap: theme.spacing["3"],
      paddingTop: theme.spacing["2"],
    },
    steps: {
      gap: theme.spacing["2"],
    },
    stepRow: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: theme.spacing["2"],
    },
    stepText: {
      flex: 1,
    },
    // The address on its own full-width line, Copy beneath it: a long unbroken address wraps
    // inside the card at 200% text and 320 points instead of pushing past its edge.
    serverRow: {
      alignItems: "flex-start",
      gap: theme.spacing["2"],
    },
    serverUrl: {
      alignSelf: "stretch",
    },
    guideWrap: {
      alignItems: "flex-start",
    },
  });
