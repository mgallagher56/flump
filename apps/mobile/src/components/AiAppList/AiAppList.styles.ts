import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

const RING = 24;

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: theme.spacing["3"],
      minHeight: theme.sizes["control.lg"],
      paddingHorizontal: theme.spacing["4"],
      paddingVertical: theme.spacing["3"],
    },
    divided: { borderTopWidth: 1, borderTopColor: theme.colors.border },
    words: { flex: 1 },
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
  });
