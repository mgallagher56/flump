import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      columnGap: theme.spacing["4"],
      rowGap: theme.spacing["2"],
      paddingHorizontal: theme.spacing["5"],
      paddingVertical: theme.spacing["4"],
      borderWidth: 1,
      borderRadius: theme.radii.tray,
      borderColor: theme.colors["border.hero"],
      backgroundColor: theme.colors["surface.hero"],
      boxShadow: theme.shadows.heroGlow,
    },
    updating: { opacity: 0.6 },
  });
