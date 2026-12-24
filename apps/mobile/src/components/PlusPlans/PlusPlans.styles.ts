import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

const RING = 22;

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    plans: { flexDirection: "row", gap: theme.spacing["3"] },
    stacked: { flexDirection: "column" },
    plan: {
      flexGrow: 1,
      flexBasis: 0,
      minHeight: theme.sizes["control.lg"],
      padding: theme.spacing["3"],
      borderWidth: 2,
      borderColor: theme.colors.border,
      borderRadius: theme.radii.lg,
      backgroundColor: theme.colors["surface.card"],
      overflow: "hidden",
    },
    planStacked: { flexBasis: "auto" },
    planChosen: {
      borderColor: theme.colors["primary.solid"],
      backgroundColor: theme.colors["primary.subtle"],
    },
    planTop: { flexDirection: "row", alignItems: "center", gap: theme.spacing["2"] },
    grow: { flex: 1 },
    ring: {
      width: RING,
      height: RING,
      alignItems: "center",
      justifyContent: "center",
      borderWidth: 2,
      borderColor: theme.colors["border.strong"],
      borderRadius: theme.radii.full,
    },
    ringChosen: { borderColor: theme.colors["primary.solid"] },
    dot: {
      width: RING / 2,
      height: RING / 2,
      borderRadius: theme.radii.full,
      backgroundColor: theme.colors["primary.solid"],
    },
    links: { flexDirection: "row", flexWrap: "wrap", columnGap: theme.spacing["4"] },
  });
