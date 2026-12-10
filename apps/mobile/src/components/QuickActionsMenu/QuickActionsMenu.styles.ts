import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    // A card that scrolls inside when its rows do not fit (200% text, a short screen).
    panel: {
      flexShrink: 1,
      alignSelf: "stretch",
      borderRadius: theme.radii.tray,
      borderWidth: 1,
      borderColor: theme.colors["border.subtle"],
      backgroundColor: theme.colors["surface.card"],
      boxShadow: theme.shadows.overlay,
      overflow: "hidden",
    },
    header: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      justifyContent: "space-between",
      gap: theme.spacing["2"],
      paddingLeft: theme.spacing["4"],
      paddingRight: theme.spacing["2"],
      paddingTop: theme.spacing["2"],
      borderBottomWidth: 1,
      borderBottomColor: theme.colors["border.subtle"],
    },
    title: { flexShrink: 1 },
    list: { paddingVertical: theme.spacing["2"] },
    section: { paddingTop: theme.spacing["2"] },
    sectionHeading: {
      paddingHorizontal: theme.spacing["4"],
      paddingBottom: theme.spacing["1"],
    },
    choose: {
      marginTop: theme.spacing["2"],
      borderTopWidth: 1,
      borderTopColor: theme.colors["border.subtle"],
      paddingTop: theme.spacing["2"],
    },
  });
