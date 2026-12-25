import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/**
 * Three 48 point targets side by side over a shorter track, so the switch looks no heavier than the
 * menu's rows. The track and the raised segment take OptionList's segmented look (web's Tabs track).
 */
export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    group: { flexDirection: "row", alignSelf: "flex-start" },
    track: {
      ...StyleSheet.absoluteFill,
      top: theme.spacing["1"],
      bottom: theme.spacing["1"],
      backgroundColor: theme.colors["surface.sunken"],
      borderWidth: 1,
      borderColor: theme.colors["border.subtle"],
      borderRadius: theme.radii.lg,
      boxShadow: theme.shadows.tabTrack,
    },
    target: { padding: theme.spacing["2"], borderRadius: theme.radii.lg },
    segment: {
      alignItems: "center",
      justifyContent: "center",
      padding: theme.spacing["2"],
      borderRadius: theme.radii.md,
    },
    segmentChosen: {
      backgroundColor: theme.colors["surface.card"],
      boxShadow: theme.shadows.tabCurrent,
    },
  });
