import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    // Under the drawer's toggle; the split lays out the basis or price, the two questions, the
    // figure and the notes, 16 apart in one column on a phone.
    panel: { paddingTop: theme.spacing["3"] },
    result: { gap: theme.spacing["1"] },
  });
