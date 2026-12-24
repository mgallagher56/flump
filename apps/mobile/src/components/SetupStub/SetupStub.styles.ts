import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

const NOTCH = 20;

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    stub: {
      gap: theme.spacing["2"],
      paddingHorizontal: theme.spacing["5"],
      paddingTop: theme.spacing["4"],
      paddingBottom: theme.spacing["4"],
      borderWidth: 1,
      borderTopWidth: 0,
      borderColor: theme.colors["material.paper.edge"],
      borderBottomLeftRadius: theme.radii.panel,
      borderBottomRightRadius: theme.radii.panel,
      backgroundColor: theme.colors["primary.subtle"],
      boxShadow: theme.shadows.depth,
    },
    compact: { paddingTop: theme.spacing["2"], paddingBottom: theme.spacing["2"] },
    tear: { position: "absolute", top: 0, left: NOTCH / 2, right: NOTCH / 2 },
    // Half a hole in each edge where the stub tears off, in the page's own colour.
    notch: {
      position: "absolute",
      top: -NOTCH / 2,
      width: NOTCH / 2,
      height: NOTCH,
      borderWidth: 1,
      borderColor: theme.colors["material.paper.edge"],
      backgroundColor: theme.colors["surface.canvas"],
    },
    notchStart: {
      left: -1,
      borderLeftWidth: 0,
      borderTopRightRadius: NOTCH / 2,
      borderBottomRightRadius: NOTCH / 2,
    },
    notchEnd: {
      right: -1,
      borderRightWidth: 0,
      borderTopLeftRadius: NOTCH / 2,
      borderBottomLeftRadius: NOTCH / 2,
    },
  });
