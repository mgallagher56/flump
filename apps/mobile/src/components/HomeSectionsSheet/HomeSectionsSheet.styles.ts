import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    row: { flexDirection: "row", alignItems: "center", gap: theme.spacing["2"] },
    rowLarge: { flexDirection: "column", alignItems: "stretch" },
    choice: { flexGrow: 1, flexShrink: 1, minWidth: 0 },
    moves: { flexDirection: "row" },
    move: {
      width: theme.sizes["control.lg"],
      height: theme.sizes["control.lg"],
      alignItems: "center",
      justifyContent: "center",
      borderRadius: theme.radii.control,
    },
    inert: { opacity: 0.4 },
    reset: { alignSelf: "flex-start", marginLeft: -theme.spacing["4"] },
  });
