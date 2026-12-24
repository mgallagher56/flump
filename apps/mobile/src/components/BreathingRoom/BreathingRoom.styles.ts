import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { alignSelf: "stretch", gap: theme.spacing["3"] },
    addons: { flexDirection: "row", alignItems: "center" },
    iconAction: {
      alignItems: "center",
      justifyContent: "center",
      minWidth: theme.sizes["control.lg"],
      minHeight: theme.sizes["control.lg"],
      borderRadius: theme.radii.full,
    },
    result: { gap: theme.spacing["0"] },
    tip: { gap: theme.spacing["1"] },
    start: { alignSelf: "flex-start" },
  });
