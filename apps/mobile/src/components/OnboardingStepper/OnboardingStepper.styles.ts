import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["2"] },
    segments: { flexDirection: "row", gap: theme.spacing["1"] },
    // A thin bar, drawn only: its share of the row is the step's.
    segment: {
      flex: 1,
      minHeight: theme.spacing["1"],
      borderRadius: theme.radii.full,
      backgroundColor: theme.colors["border.subtle"],
    },
    filled: { backgroundColor: theme.colors.primary },
  });
