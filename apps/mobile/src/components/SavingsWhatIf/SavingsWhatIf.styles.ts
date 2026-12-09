import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** Web's "Years ahead" range (its slider's 1 to 40). */
export const MIN_YEARS = 1;
export const MAX_YEARS = 40;

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["4"] },
    panel: { gap: theme.spacing["3"] },
    result: { gap: theme.spacing["1"] },
    // The switch takes the row beside the "i", which wraps under it at large text.
    fill: { flex: 1 },
  });
