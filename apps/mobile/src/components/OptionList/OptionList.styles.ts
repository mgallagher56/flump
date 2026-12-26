import { Platform, StyleSheet } from "react-native";
import { CONTROL_BORDER_WIDTH } from "../../theme/borders";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** The chosen stamp's badge, wide enough for its tick turned on its corner. */
const BADGE = 18;
/** Clips Android's ripple to the corners; iOS has none, and there it would cut a shadow. */
const CLIP = Platform.OS === "android" ? { overflow: "hidden" as const } : null;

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
    swatch: {
      width: theme.spacing["6"],
      height: theme.spacing["6"],
      borderRadius: theme.radii.full,
      borderWidth: 1,
      borderColor: theme.colors.border,
      overflow: "hidden",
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
      ...CLIP,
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
    // Side by side whatever the lines under the names need: they wrap inside.
    segmentEven: { flexBasis: 0, paddingHorizontal: theme.spacing["2"] },
    segmentLine: { textAlign: "center" },
    pills: { flexDirection: "row", flexWrap: "wrap", gap: theme.spacing["2"] },
    pill: {
      justifyContent: "center",
      paddingHorizontal: theme.spacing["4"],
      paddingVertical: theme.spacing["2"],
      borderWidth: CONTROL_BORDER_WIDTH,
      borderColor: theme.colors["border.input"],
      borderRadius: theme.radii.panel,
      backgroundColor: theme.colors["surface.card"],
      ...CLIP,
    },
    pillChosen: {
      backgroundColor: theme.colors["primary.solid"],
      borderColor: theme.colors["primary.solid"],
    },
    pillLabel: { textAlign: "center" },
    pillLabelChosen: { color: theme.colors["primary.foreground"], fontWeight: "600" },
    stamps: { flexDirection: "row", gap: theme.spacing["1"] },
    stamp: {
      flex: 1,
      alignItems: "center",
      gap: theme.spacing["2"],
      paddingVertical: theme.spacing["1"],
      borderRadius: theme.radii.lg,
      ...CLIP,
    },
    stampLabel: { textAlign: "center" },
    // Room for the chosen ring, so choosing moves nothing.
    stampRing: {
      padding: theme.spacing["1"],
      borderWidth: 2,
      borderColor: "transparent",
      borderRadius: theme.radii.full,
    },
    stampRingChosen: { borderColor: theme.colors["primary.solid"] },
    // A tick from the bottom and right borders of a small box turned, as TickBox draws its own.
    tick: {
      width: 5,
      height: 9,
      marginTop: -2,
      borderBottomWidth: 2,
      borderRightWidth: 2,
      borderColor: theme.colors["primary.foreground"],
      transform: [{ rotate: "45deg" }],
    },
    stampTick: {
      position: "absolute",
      right: -theme.spacing["1"],
      bottom: -theme.spacing["1"],
      width: BADGE,
      height: BADGE,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: theme.radii.full,
      backgroundColor: theme.colors["primary.solid"],
    },
  });
