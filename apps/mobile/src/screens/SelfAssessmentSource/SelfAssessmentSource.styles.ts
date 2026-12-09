import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    section: { gap: theme.spacing["3"] },
    group: { gap: theme.spacing["2"], alignItems: "flex-start" },
    // "Add income" and "Add expense" side by side, wrapping at large text.
    actions: { flexDirection: "row", flexWrap: "wrap", gap: theme.spacing["2"] },
  });
