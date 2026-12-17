import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    body: { gap: theme.spacing["4"] },
    // Close at the start, the section's first action at the end; stacked when they need the width.
    actions: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "flex-end",
      gap: theme.spacing["3"],
    },
    action: { flexGrow: 1 },
  });
