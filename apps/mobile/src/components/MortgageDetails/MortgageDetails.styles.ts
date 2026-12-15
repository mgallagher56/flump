import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["3"] },
    header: { flexDirection: "row", alignItems: "flex-start", gap: theme.spacing["3"] },
    headerText: { flex: 1, gap: theme.spacing["1"] },
    edit: { alignSelf: "flex-start" },
    savedLine: { flexDirection: "row", alignItems: "center", gap: theme.spacing["2"] },
    row: { gap: theme.spacing["1"] },
    // The facts one under another, 8 apart: the card's own gap, as when they sat in it directly.
    facts: { gap: theme.spacing["2"] },
  });
