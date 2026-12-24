import { zIndex } from "@flump/tokens/native";
import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** The widest the switch and its details run, on a tablet. */
const MAX_WIDTH = 480;

export const createStyles = (theme: Theme) => {
  const floating = {
    backgroundColor: theme.colors["surface.overlay"],
    borderWidth: 1,
    borderColor: theme.colors["border.strong"],
    borderRadius: theme.radii["2xl"],
    boxShadow: theme.shadows.overlay,
  };
  return StyleSheet.create({
    layer: {
      ...StyleSheet.absoluteFill,
      zIndex: zIndex.overlay,
      justifyContent: "flex-end",
      alignItems: "center",
      gap: theme.spacing["2"],
      paddingHorizontal: theme.spacing["3"],
      paddingTop: theme.spacing["3"],
    },
    details: { ...floating, width: "100%", maxWidth: MAX_WIDTH, flexShrink: 1 },
    detailsContent: { padding: theme.spacing["4"] },
    heading: {
      flexDirection: "row",
      alignItems: "center",
      gap: theme.spacing["3"],
      marginBottom: theme.spacing["2"],
    },
    headingWords: { flexShrink: 1 },
    row: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "space-between",
      columnGap: theme.spacing["3"],
      paddingVertical: theme.spacing["2"],
      borderTopWidth: 1,
      borderTopColor: theme.colors["border.subtle"],
    },
    track: {
      ...floating,
      flexDirection: "row",
      width: "100%",
      maxWidth: MAX_WIDTH,
      gap: theme.spacing["1"],
      padding: theme.spacing["1"],
    },
    segment: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: theme.spacing["2"],
      paddingHorizontal: theme.spacing["2"],
      borderRadius: theme.radii.xl,
    },
    grows: { flex: 1 },
    chosen: { backgroundColor: theme.colors["primary.solid"] },
    chosenInk: { color: theme.colors["primary.foreground"] },
    label: { flexShrink: 1 },
  });
};
