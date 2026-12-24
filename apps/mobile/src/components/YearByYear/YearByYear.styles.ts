import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["4"] },
    group: { gap: theme.spacing["2"] },
    line: {
      gap: theme.spacing["2"],
      paddingHorizontal: theme.spacing["4"],
      paddingVertical: theme.spacing["density.rowPadY"],
    },
    divided: { borderTopWidth: 1, borderTopColor: theme.colors["border.subtle"] },
    // The tint reaches past the figure, so the row starts that much further out.
    years: {
      flexDirection: "row",
      flexWrap: "wrap",
      marginHorizontal: -theme.spacing["2"],
    },
    year: {
      gap: theme.spacing["1"],
      paddingHorizontal: theme.spacing["2"],
      paddingVertical: theme.spacing["1"],
      borderRadius: theme.radii.control,
    },
    selected: { backgroundColor: theme.colors["surface.subtle"] },
    action: { alignSelf: "flex-start" },
  });
