import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** The rows touch with a fine line between them, as `AccountGroup`'s. */
export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    rows: { gap: theme.spacing["0"] },
    divided: { borderTopWidth: 1, borderTopColor: theme.colors["border.subtle"] },
  });
