import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["4"] },
    result: { gap: theme.spacing["1"] },
    row: { flexDirection: "row", flexWrap: "wrap", gap: theme.spacing["2"] },
    // At large text the figure goes under its label, so neither squeezes the other.
    rowStacked: { gap: theme.spacing["1"] },
    section: { gap: theme.spacing["2"] },
    link: { alignSelf: "flex-start" },
    fill: { flex: 1, minWidth: theme.spacing["32"] },
  });
