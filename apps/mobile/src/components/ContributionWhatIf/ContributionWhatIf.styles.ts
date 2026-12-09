import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["3"] },
    note: { gap: theme.spacing["2"] },
    link: { alignSelf: "flex-start" },
    outcome: { gap: theme.spacing["3"] },
    labelRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: theme.spacing["2"],
    },
    row: { gap: theme.spacing["1"] },
    table: { gap: theme.spacing["2"], paddingTop: theme.spacing["2"] },
    tableRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "space-between",
      gap: theme.spacing["2"],
    },
    tableLabel: { flexShrink: 1 },
  });
