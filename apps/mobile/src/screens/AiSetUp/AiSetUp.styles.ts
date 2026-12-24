import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    words: { gap: theme.spacing["1"] },
    actions: { flexDirection: "row", flexWrap: "wrap", gap: theme.spacing["3"] },
    foot: { gap: theme.spacing["2"], paddingTop: theme.spacing["2"] },
    pushed: { marginTop: "auto" },
    next: { flexGrow: 1, maxWidth: undefined },
    choices: { flexGrow: 1, gap: theme.spacing["4"] },
    centred: { textAlign: "center" },
    row: { paddingVertical: theme.spacing["3"] },
    hero: { paddingTop: theme.spacing["4"], paddingBottom: theme.spacing["2"] },
    savedRow: { flexDirection: "row", alignItems: "center", gap: theme.spacing["3"] },
    saved: { padding: theme.spacing["4"] },
    grow: { flex: 1 },
    spacer: { flexGrow: 1 },
  });
