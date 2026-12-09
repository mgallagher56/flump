import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    // One column: the basis or price, the two questions, the figure, then the notes.
    panel: { gap: theme.spacing["4"], paddingTop: theme.spacing["3"] },
    result: { gap: theme.spacing["1"] },
  });
