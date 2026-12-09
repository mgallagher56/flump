import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["4"] },
    // One column: the outcome, then the inputs, then the deposit drawer.
    panel: { gap: theme.spacing["4"] },
    multiples: { gap: theme.spacing["2"] },
  });
