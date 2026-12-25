import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    result: { gap: theme.spacing["3"] },
    figures: { gap: theme.spacing["1"] },
    badge: { alignSelf: "flex-start" },
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: theme.spacing["2"],
      paddingHorizontal: theme.spacing["3"],
      paddingVertical: theme.spacing["density.rowPadY"],
    },
    stacked: { flexDirection: "column", alignItems: "stretch", gap: theme.spacing["1"] },
    divided: { borderTopWidth: 1, borderTopColor: theme.colors["border.subtle"] },
    name: { flex: 1 },
  });
