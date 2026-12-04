import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider";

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
    op: { width: theme.spacing["4"] },
    label: { flex: 1, minWidth: 0 },
    amount: { textAlign: "right" },
    note: { fontWeight: "400" },
  });
