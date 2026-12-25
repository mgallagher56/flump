import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: theme.spacing["3"],
      paddingVertical: theme.spacing["2"],
    },
    beside: { flex: 1, flexDirection: "row", alignItems: "center", gap: theme.spacing["3"] },
    stacked: { flex: 1, gap: theme.spacing["1"] },
    words: { flex: 1 },
    figure: { textAlign: "right" },
    strong: { fontWeight: "600" },
  });
