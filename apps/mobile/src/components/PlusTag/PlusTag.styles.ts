import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    // Web's `HeaderPlusTag`: the main button's fill, so it takes the picked colour in dark.
    tag: {
      alignSelf: "center",
      maxWidth: "100%",
      paddingHorizontal: theme.spacing["2"],
      borderRadius: theme.radii.xl,
      backgroundColor: theme.colors["primary.solid"],
    },
    label: { color: theme.colors["primary.foreground"] },
  });
