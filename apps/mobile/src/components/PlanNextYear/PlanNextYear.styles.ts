import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    part: { gap: theme.spacing["4"] },
    answer: { gap: theme.spacing["3"] },
    side: { gap: theme.spacing["2"] },
    title: { gap: theme.spacing["1"], alignItems: "flex-start" },
    row: { flexDirection: "row", alignItems: "center", gap: theme.spacing["2"] },
    stacked: { flexDirection: "column", alignItems: "stretch", gap: theme.spacing["1"] },
    name: { flex: 1 },
  });
