import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    /** The reason above "Sign in again", which come into view together. */
    base: { gap: theme.spacing["3"] },
  });
