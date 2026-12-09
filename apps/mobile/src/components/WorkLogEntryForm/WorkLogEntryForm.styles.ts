import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["4"] },
    summary: { gap: theme.spacing["1"] },
    actions: { gap: theme.spacing["2"] },
  });
