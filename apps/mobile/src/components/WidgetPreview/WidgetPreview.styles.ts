import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** A home screen widget drawn on its settings page: a rounded card on the page's own colour. */
export const createStyles = ({ colors, spacing, radii }: Theme) =>
  StyleSheet.create({
    widget: {
      gap: spacing["2"],
      padding: spacing["4"],
      borderRadius: radii.xl,
      borderWidth: 1,
      borderColor: colors["border.subtle"],
      backgroundColor: colors["surface.sunken"],
    },
    hero: { backgroundColor: colors["surface.hero"], borderColor: colors["border.hero"] },
    track: {
      height: 10,
      borderRadius: radii.full,
      overflow: "hidden",
      backgroundColor: colors["surface.tint.teal"],
    },
    fill: { height: 10, backgroundColor: colors.primary },
    row: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "space-between",
      gap: spacing["2"],
    },
    actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing["2"] },
    action: {
      alignSelf: "flex-start",
      paddingVertical: spacing["2"],
      paddingHorizontal: spacing["3"],
      borderRadius: radii.lg,
      backgroundColor: colors["primary.subtle"],
    },
  });
