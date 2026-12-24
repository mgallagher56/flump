import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    // Ends at the total, which is its last part: at large text both are in the page.
    sheet: {
      paddingHorizontal: theme.spacing["5"],
      paddingTop: theme.spacing["4"],
      paddingBottom: theme.spacing["3"],
      borderWidth: 1,
      borderBottomWidth: 0,
      borderColor: theme.colors["material.paper.edge"],
      borderTopLeftRadius: theme.radii.panel,
      borderTopRightRadius: theme.radii.panel,
      backgroundColor: theme.colors["material.paper.fill"],
      boxShadow: theme.shadows.paper,
    },
    grain: {
      position: "absolute",
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      overflow: "hidden",
      borderTopLeftRadius: theme.radii.panel,
      borderTopRightRadius: theme.radii.panel,
    },
    title: { flexDirection: "row", alignItems: "center", gap: theme.spacing["3"] },
    grow: { flex: 1 },
    row: { paddingVertical: theme.spacing["3"] },
  });
