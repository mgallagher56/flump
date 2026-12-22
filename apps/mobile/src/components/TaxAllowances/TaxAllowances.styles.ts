import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    /** The section's parts: the rows, what is counted, the working, the notice. */
    base: { gap: theme.spacing["4"] },
    /** The notes, one group. */
    notes: { gap: theme.spacing["2"] },
  });
