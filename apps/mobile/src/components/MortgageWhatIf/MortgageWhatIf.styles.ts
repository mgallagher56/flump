import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["4"] },
    panel: { gap: theme.spacing["3"] },
    result: { gap: theme.spacing["1"] },
    term: { flexDirection: "row", gap: theme.spacing["3"] },
    // Years and months share the row; each wraps its label at large text.
    termField: { flex: 1 },
  });
