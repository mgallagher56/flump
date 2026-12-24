import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    result: { gap: theme.spacing["3"] },
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: theme.spacing["2"],
      paddingHorizontal: theme.spacing["3"],
      paddingVertical: theme.spacing["density.rowPadY"],
    },
    stacked: { flexDirection: "column", alignItems: "stretch", gap: theme.spacing["1"] },
    divided: { borderTopWidth: 1, borderTopColor: theme.colors["border.subtle"] },
    total: { borderTopColor: theme.colors["border.strong"] },
    name: { flex: 1 },
    cell: { flex: 1, alignItems: "flex-end" },
    end: { textAlign: "right" },
    retirement: { gap: theme.spacing["1"] },
    link: { alignSelf: "flex-start" },
  });
