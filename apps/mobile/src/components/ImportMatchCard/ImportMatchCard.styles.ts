import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["4"] },
    sides: { flexDirection: "row", gap: theme.spacing["3"] },
    stacked: { flexDirection: "column" },
    side: { flex: 1, gap: theme.spacing["1"] },
    stackedSide: { gap: theme.spacing["1"] },
    arrow: { paddingTop: theme.spacing["6"] },
    struck: { textDecorationLine: "line-through" },
  });
