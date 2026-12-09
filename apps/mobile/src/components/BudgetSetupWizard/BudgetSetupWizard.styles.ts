import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    root: { gap: theme.spacing["4"] },
    heading: { gap: theme.spacing["1"] },
    points: { gap: theme.spacing["2"] },
    point: { flexDirection: "row", alignItems: "flex-start", gap: theme.spacing["2"] },
    pointText: { flex: 1 },
    choice: { gap: theme.spacing["3"] },
    nav: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "space-between",
      gap: theme.spacing["2"],
    },
  });
