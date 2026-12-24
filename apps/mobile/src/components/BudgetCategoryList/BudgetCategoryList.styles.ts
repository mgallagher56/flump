import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { alignSelf: "stretch", gap: theme.spacing["3"] },
    heading: { gap: theme.spacing["1"], alignItems: "flex-start" },
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: theme.spacing["3"],
      paddingHorizontal: theme.spacing["4"],
      paddingVertical: theme.spacing["density.rowPadY"] + theme.spacing["1"],
    },
    // Large text: the tile and chevron stay by the name, as an account row's.
    rowStacked: { alignItems: "flex-start" },
    openRow: { backgroundColor: theme.colors["surface.subtle"] },
    divided: { borderTopWidth: 1, borderTopColor: theme.colors["border.subtle"] },
    inOther: { marginLeft: theme.spacing["6"] },
    // The name wraps by word; the figure sits beside it, or under it at large text.
    name: { flex: 1, gap: theme.spacing["0"] },
    // The ledger's amount column (A7): right-aligned; the figure keeps its own width (Money
    // shrinks a figure that cannot fit, never breaking it). At large text it leaves this column.
    amount: { alignItems: "flex-end", flexShrink: 0 },
    down: { transform: [{ rotate: "90deg" }] },
    up: { transform: [{ rotate: "-90deg" }] },
    entries: {
      paddingHorizontal: theme.spacing["4"],
      paddingBottom: theme.spacing["3"],
      gap: theme.spacing["2"],
    },
    entry: { flexDirection: "row", alignItems: "center", gap: theme.spacing["3"] },
  });
