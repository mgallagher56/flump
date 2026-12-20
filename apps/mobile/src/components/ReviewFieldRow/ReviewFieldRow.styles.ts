import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    // Values wrap at large text, and a long staged text keeps the row's width.
    base: { gap: theme.spacing["1"], paddingVertical: theme.spacing["1"] },
  });
