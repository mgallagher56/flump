import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["3"] },
    listActions: { flexDirection: "row", flexWrap: "wrap", gap: theme.spacing["2"] },
    row: {
      gap: theme.spacing["2"],
      paddingHorizontal: theme.spacing["4"],
      paddingVertical: theme.spacing["3"],
    },
    /** The row's words, read as one label; the buttons stay their own stops. */
    details: { gap: theme.spacing["2"] },
    divided: { borderTopWidth: 1, borderTopColor: theme.colors["border.subtle"] },
    headerRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      justifyContent: "space-between",
      gap: theme.spacing["2"],
    },
    title: { flexShrink: 1 },
    meta: { gap: theme.spacing["1"] },
    figures: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "baseline",
      justifyContent: "space-between",
      gap: theme.spacing["2"],
    },
    /** Hours, rates and amounts line up in columns (AGENTS.md section 2). */
    figure: { fontVariant: ["tabular-nums"] },
    actions: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: theme.spacing["2"],
    },
    /** An icon alone (edit, delete), in a touch target as tall as a large control. */
    iconAction: {
      alignItems: "center",
      justifyContent: "center",
      minWidth: theme.sizes["control.lg"],
      minHeight: theme.sizes["control.lg"],
      borderRadius: theme.radii.full,
    },
  });
