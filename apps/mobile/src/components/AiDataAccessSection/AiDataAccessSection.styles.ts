import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    section: { gap: theme.spacing["3"] },
    sets: { alignSelf: "stretch", gap: theme.spacing["3"] },
    sheetHeader: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      justifyContent: "space-between",
      gap: theme.spacing["3"],
    },
    sheetTitle: { flexShrink: 1 },
    // The names and details switch, set apart from the data sets by a rule.
    details: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors["border.subtle"],
      paddingTop: theme.spacing["3"],
    },
    actionRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: theme.spacing["3"],
    },
  });
