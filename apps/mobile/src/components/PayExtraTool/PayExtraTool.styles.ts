import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["4"] },
    result: { gap: theme.spacing["1"] },
    table: { gap: theme.spacing["2"] },
  });
