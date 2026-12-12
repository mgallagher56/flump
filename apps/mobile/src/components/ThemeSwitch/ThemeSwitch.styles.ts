import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/**
 * The words and the segments on one row, wrapping the segments under the words where both do not
 * fit. The track and the raised segment take OptionList's segmented look (web's Tabs track).
 */
export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    row: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: theme.spacing["2"],
    },
    label: { flexGrow: 1, flexShrink: 1 },
    track: {
      flexDirection: "row",
      gap: theme.spacing["1"],
      padding: theme.spacing["1"],
      backgroundColor: theme.colors["surface.sunken"],
      borderWidth: 1,
      borderColor: theme.colors["border.subtle"],
      borderRadius: theme.radii.xl,
      boxShadow: theme.shadows.tabTrack,
    },
    // Pressable gives each segment its 48 point target; the padding keeps the glyph off the edge
    // when the icon grows with the text size.
    segment: {
      alignItems: "center",
      justifyContent: "center",
      padding: theme.spacing["2"],
      borderRadius: theme.radii.lg,
    },
    segmentChosen: {
      backgroundColor: theme.colors["surface.card"],
      boxShadow: theme.shadows.tabCurrent,
    },
  });
