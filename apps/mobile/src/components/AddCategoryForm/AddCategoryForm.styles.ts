import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { alignSelf: "stretch", gap: theme.spacing["4"] },
    group: { gap: theme.spacing["2"] },
    suggestions: { flexDirection: "row", flexWrap: "wrap", gap: theme.spacing["2"] },
    actions: { gap: theme.spacing["2"] },
  });
