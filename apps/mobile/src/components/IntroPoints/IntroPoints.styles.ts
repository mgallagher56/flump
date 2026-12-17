import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    root: { alignSelf: "stretch", gap: theme.spacing["3"] },
    // The area's name with its stamp, as a pill above the heading.
    chip: {
      flexDirection: "row",
      alignItems: "center",
      alignSelf: "flex-start",
      gap: theme.spacing["2"],
      paddingVertical: theme.spacing["1"],
      paddingLeft: theme.spacing["1"],
      paddingRight: theme.spacing["3"],
      borderRadius: theme.radii.full,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors["border.subtle"],
      backgroundColor: theme.colors["surface.card"],
    },
    chipLabel: { flexShrink: 1 },
    list: { gap: theme.spacing["2"] },
    point: { flexDirection: "row", alignItems: "flex-start", gap: theme.spacing["2"] },
    pointText: { flex: 1 },
  });
