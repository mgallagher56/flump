import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    account: { gap: theme.spacing["2"] },
    card: { gap: theme.spacing["3"] },
  });
