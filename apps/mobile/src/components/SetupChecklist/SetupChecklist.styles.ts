import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    header: { flexDirection: "row", alignItems: "center", gap: theme.spacing["3"] },
    toggle: { flex: 1, justifyContent: "center" },
    actions: { flexDirection: "row", flexWrap: "wrap", gap: theme.spacing["2"] },
    list: { gap: theme.spacing["4"], paddingTop: theme.spacing["2"] },
    step: { flexDirection: "row", gap: theme.spacing["3"] },
    mark: { paddingTop: theme.spacing["1"] },
    grow: { flex: 1, gap: theme.spacing["1"] },
    finished: { flexDirection: "row", gap: theme.spacing["3"], alignItems: "flex-start" },
  });
