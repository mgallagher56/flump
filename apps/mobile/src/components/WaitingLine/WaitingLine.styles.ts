import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

const DOT = 12;
const RING = 5;

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    row: { flexDirection: "row", alignItems: "center", gap: theme.spacing["2"] },
    ring: {
      padding: RING,
      borderRadius: theme.radii.full,
      backgroundColor: theme.colors["primary.subtle"],
    },
    dot: {
      width: DOT,
      height: DOT,
      borderRadius: theme.radii.full,
      backgroundColor: theme.colors.primary,
    },
    words: { flex: 1 },
  });
