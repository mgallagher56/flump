import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["4"] },
    row: { flexDirection: "row", alignItems: "stretch" },
    rule: { borderTopWidth: 1, borderTopColor: theme.colors.border },
    stacked: { gap: theme.spacing["1"], padding: theme.spacing["4"] },
    stackedPlan: { flexDirection: "row", alignItems: "center", gap: theme.spacing["2"] },
    name: { flex: 4, justifyContent: "center", padding: theme.spacing["3"] },
    plan: {
      flex: 3,
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: theme.spacing["1"],
      paddingVertical: theme.spacing["3"],
    },
    plus: { backgroundColor: theme.colors["primary.subtle"] },
    centred: { textAlign: "center" },
    group: { padding: theme.spacing["3"], backgroundColor: theme.colors["surface.sunken"] },
  });
