import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    card: { flexGrow: 1, gap: theme.spacing["4"] },
    top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
    // The glyph sits level with the card's own padding; its target reaches past it.
    options: {
      width: theme.sizes["control.lg"],
      height: theme.sizes["control.lg"],
      marginRight: -theme.spacing["3"],
      alignItems: "center",
      justifyContent: "center",
      borderRadius: theme.radii.control,
    },
  });
