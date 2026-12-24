import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    section: { gap: theme.spacing["4"] },
    actions: { gap: theme.spacing["2"] },
  });
