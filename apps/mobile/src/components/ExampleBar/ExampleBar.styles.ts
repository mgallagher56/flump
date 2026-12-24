import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** Dark in both colour themes, so it never looks like part of the page under it. */
export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    bar: { backgroundColor: theme.colors["surface.contrast"] },
    row: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      justifyContent: "space-between",
      columnGap: theme.spacing["3"],
      rowGap: theme.spacing["2"],
      paddingHorizontal: theme.spacing["page.gutter.sm"],
      paddingVertical: theme.spacing["2"],
    },
    words: { flexShrink: 1 },
    ink: { color: theme.colors["text.onContrast"] },
    action: {
      justifyContent: "center",
      paddingHorizontal: theme.spacing["4"],
      borderRadius: theme.radii.xl,
      backgroundColor: theme.colors["text.onContrast"],
    },
    actionInk: { color: theme.colors["surface.contrast"] },
  });
