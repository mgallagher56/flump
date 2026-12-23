import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    fields: { gap: theme.spacing["4"] },
    results: { gap: theme.spacing["4"] },
    side: { gap: theme.spacing["3"] },
    total: { gap: theme.spacing["1"] },
    lines: { gap: theme.spacing["2"] },
  });
