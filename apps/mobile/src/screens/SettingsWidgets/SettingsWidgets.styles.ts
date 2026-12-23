import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** Spacing inside each card on Settings, Home screen. */
export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    section: { gap: theme.spacing["4"] },
  });
