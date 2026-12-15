import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["4"] },
    // The fields one under another, 16 apart: the form's own gap.
    fields: { gap: theme.spacing["4"] },
  });
