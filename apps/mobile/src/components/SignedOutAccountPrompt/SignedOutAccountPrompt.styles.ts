import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    content: { gap: theme.spacing["3"] },
    rule: {
      borderTopWidth: 1,
      borderTopColor: theme.colors.border,
      paddingTop: theme.spacing["1"],
    },
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: theme.spacing["3"],
      paddingHorizontal: theme.spacing["4"],
      paddingVertical: theme.spacing["density.rowPadY"],
      borderRadius: theme.radii.control,
    },
    pressed: { backgroundColor: theme.colors["surface.hover"] },
    words: { flex: 1, gap: theme.spacing["1"] },
    name: { fontWeight: "600" },
  });
