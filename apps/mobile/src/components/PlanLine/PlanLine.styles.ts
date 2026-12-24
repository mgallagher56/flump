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
    stacked: { flexDirection: "column", alignItems: "stretch", gap: theme.spacing["1"] },
    words: { flex: 1 },
    wordsStacked: { flex: 0 },
    figure: { textAlign: "right" },
    strong: { fontWeight: "600" },
  });
