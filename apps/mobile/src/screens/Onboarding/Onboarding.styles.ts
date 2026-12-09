import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    header: { gap: theme.spacing["2"], alignItems: "flex-start" },
    step: { gap: theme.spacing["5"] },
    heading: { gap: theme.spacing["1"] },
    nav: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "flex-end",
      gap: theme.spacing["2"],
    },
    group: { gap: theme.spacing["2"] },
    groupHeader: { flexDirection: "row", alignItems: "center", gap: theme.spacing["2"] },
    grow: { flex: 1 },
    row: { flexDirection: "row", flexWrap: "wrap", gap: theme.spacing["2"] },
    badges: { flexDirection: "row", flexWrap: "wrap", gap: theme.spacing["2"] },
    finish: { gap: theme.spacing["2"] },
    /** Review figures line up digit for digit (AGENTS.md section 2), as Money's. */
    figure: { fontVariant: ["tabular-nums"] },
  });
