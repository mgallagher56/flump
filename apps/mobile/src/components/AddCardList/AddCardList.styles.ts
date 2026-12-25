import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["3"] },
    card: {
      flexDirection: "row",
      alignItems: "center",
      gap: theme.spacing["3"],
      padding: theme.spacing["4"],
      borderRadius: theme.radii.lg,
      borderWidth: 1,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors["surface.card"],
    },
    onHome: { borderColor: theme.colors.primary },
    words: { flex: 1, alignItems: "flex-start", gap: theme.spacing["1"] },
  });
