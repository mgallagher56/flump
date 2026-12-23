import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    // Web's visually hidden pattern: a 1 point clipped box out of the flow, still read.
    visuallyHidden: {
      position: "absolute",
      width: 1,
      height: 1,
      margin: -1,
      padding: 0,
      overflow: "hidden",
    },
    group: { gap: theme.spacing["1"] },
    rows: { gap: theme.spacing["1"] },
    option: {
      flexDirection: "row",
      alignItems: "center",
      gap: theme.spacing["3"],
      paddingVertical: theme.spacing["2"],
    },
    // The words wrap at large text rather than clip.
    label: { flex: 1 },
    ring: {
      width: theme.spacing["6"],
      height: theme.spacing["6"],
      borderRadius: theme.radii.full,
      borderWidth: 2,
      borderColor: theme.colors["border.strong"],
      alignItems: "center",
      justifyContent: "center",
    },
    // The chosen mark raised: web's checked radio card depth (radioChecked: the selected ring, a lit
    // edge and a soft lift), on the mark as the row has no card.
    ringChosen: {
      borderColor: theme.colors["primary.solid"],
      boxShadow: theme.shadows.radioChecked,
    },
    dot: {
      width: theme.spacing["3"],
      height: theme.spacing["3"],
      borderRadius: theme.radii.full,
      backgroundColor: theme.colors["primary.solid"],
    },
    // Segmented (spec 2.6): web's Tabs track, sunken with a faint shade pressed in at the top.
    // Segments share the row and wrap onto their own rows at large text rather than clip.
    track: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: theme.spacing["1"],
      padding: theme.spacing["1"],
      backgroundColor: theme.colors["surface.sunken"],
      borderWidth: 1,
      borderColor: theme.colors["border.subtle"],
      borderRadius: theme.radii.xl,
      boxShadow: theme.shadows.tabTrack,
    },
    segment: {
      flexGrow: 1,
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: theme.spacing["4"],
      paddingVertical: theme.spacing["2"],
      borderRadius: theme.radii.lg,
    },
    // Three or more: less room either side, so they keep one row on a narrow phone.
    segmentOfMany: { paddingHorizontal: theme.spacing["2"] },
    // The chosen segment raised out of the track on the card colour (tabCurrent).
    segmentChosen: {
      backgroundColor: theme.colors["surface.card"],
      boxShadow: theme.shadows.tabCurrent,
    },
    // Web's tab label: semibold, muted until chosen (the Text colour), centred when it wraps.
    segmentLabel: { fontWeight: "600", textAlign: "center" },
  });
