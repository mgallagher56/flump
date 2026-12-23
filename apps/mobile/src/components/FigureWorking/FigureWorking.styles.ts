import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** A working's lines (web's FigureWorking rows): sign, what it is, amount lined up on the right. */
export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    lines: { gap: theme.spacing["1"] },
    row: { flexDirection: "row", alignItems: "baseline", gap: theme.spacing["2"] },
    result: {
      borderTopWidth: 1,
      borderTopColor: theme.colors.border,
      paddingTop: theme.spacing["1"],
      marginTop: theme.spacing["1"],
    },
    // A minimum, not a width: the sign grows with the person's text size.
    op: { minWidth: theme.spacing["4"] },
    label: { flex: 1, minWidth: 0 },
    // Beside the label, or under it at large text. A long amount ("September 2031") wraps rather than squeezing the label to nothing.
    amount: { textAlign: "right", flexShrink: 1, maxWidth: "50%" },
    note: { fontWeight: "400" },
  });
