import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** Spacing inside the Motion card on This phone. */
export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    motion: { gap: theme.spacing["2"] },
  });
