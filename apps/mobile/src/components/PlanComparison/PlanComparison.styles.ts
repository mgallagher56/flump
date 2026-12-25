import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const SIDE_BASIS = 240;

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { alignSelf: "stretch", gap: theme.spacing["4"] },
    sides: { flexDirection: "row", flexWrap: "wrap", gap: theme.spacing["4"] },
    side: { flexGrow: 1, flexShrink: 1 },
    inMonth: { gap: theme.spacing["3"] },
    title: { alignItems: "flex-start", gap: theme.spacing["1"] },
    rows: { gap: theme.spacing["3"] },
    row: { gap: theme.spacing["1"] },
    basis: { gap: theme.spacing["1"] },
    period: { gap: theme.spacing["2"] },
    monthHead: {
      flexDirection: "row",
      alignItems: "flex-end",
      gap: theme.spacing["2"],
      paddingHorizontal: theme.spacing["3"],
      paddingVertical: theme.spacing["3"],
    },
    month: {
      flexDirection: "row",
      alignItems: "center",
      gap: theme.spacing["2"],
      minHeight: theme.sizes["control.lg"],
      paddingHorizontal: theme.spacing["3"],
      paddingVertical: theme.spacing["2"],
    },
    figures: { flex: 1, flexDirection: "row", alignItems: "center", gap: theme.spacing["2"] },
    figuresStacked: { flex: 1, gap: theme.spacing["1"] },
    stacked: { flexDirection: "column", alignItems: "stretch", gap: theme.spacing["1"] },
    divided: { borderTopWidth: 1, borderTopColor: theme.colors["border.subtle"] },
    name: { flex: 1 },
    cell: { flex: 1, alignItems: "flex-end" },
    end: { textAlign: "right" },
    detail: { paddingHorizontal: theme.spacing["3"], paddingBottom: theme.spacing["3"] },
    down: { transform: [{ rotate: "90deg" }] },
    up: { transform: [{ rotate: "-90deg" }] },
  });
