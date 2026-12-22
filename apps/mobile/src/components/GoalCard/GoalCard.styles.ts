import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    // Grows to its row's height beside a taller card in a wide page's goal grid; no effect stacked.
    base: { gap: theme.spacing["3"], flexGrow: 1 },
    header: { gap: theme.spacing["1"] },
    lines: { gap: theme.spacing["1"] },
    actions: { flexDirection: "row", flexWrap: "wrap", gap: theme.spacing["2"] },
  });
