import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** Spacing for the Profile screen's money basics section. */
export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    basics: { gap: theme.spacing["3"] },
  });
