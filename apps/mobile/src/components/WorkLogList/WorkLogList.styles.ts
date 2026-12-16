import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["3"] },
    filters: { gap: theme.spacing["3"] },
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
    /** The checkbox row: the 48 point target comes from Pressable. */
    select: {
      flexDirection: "row",
      alignItems: "center",
      gap: theme.spacing["2"],
      paddingRight: theme.spacing["2"],
    },
    box: {
      width: theme.spacing["6"],
      height: theme.spacing["6"],
      borderRadius: theme.radii.sm,
      borderWidth: 2,
      borderColor: theme.colors["border.input"],
      backgroundColor: theme.colors["surface.card"],
      alignItems: "center",
      justifyContent: "center",
    },
    boxChecked: {
      borderColor: theme.colors["primary.solid"],
      backgroundColor: theme.colors["primary.subtle"],
    },
    boxDisabled: { borderColor: theme.colors["border.strong"] },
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
