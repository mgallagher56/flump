import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["3"] },
    body: { gap: theme.spacing["3"] },
    header: { flexDirection: "row", alignItems: "center", gap: theme.spacing["3"] },
    name: { flex: 1 },
    figure: { gap: theme.spacing["1"] },
    actions: { flexDirection: "row", flexWrap: "wrap", gap: theme.spacing["2"] },
  });
