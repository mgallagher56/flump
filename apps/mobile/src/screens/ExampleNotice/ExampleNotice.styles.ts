import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({ actions: { gap: theme.spacing["3"], marginTop: theme.spacing["2"] } });
