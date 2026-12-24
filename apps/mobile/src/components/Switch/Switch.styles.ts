import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** Outlined border width for an off track (enabled or disabled) and the disabled on thumb edge. */
const DISABLED_TRACK_BORDER = 1.5;

/** Small ActivityIndicator box (20x20 on iOS and Android), always reserved so saving never shifts the label. */
const BUSY_SLOT_SIZE = 20;

/**
 * The platform switch's size, so the drawn one looks as React Native's did: iOS's 51 by 31 track
 * with a 27 thumb inset by 2, and Android's Material track (36 by 14) with a 20 thumb that stands
 * out above and below it.
 */
const SWITCH_SHAPE = {
  ios: { width: 51, height: 31, inset: 2, thumb: 27 },
  android: { width: 36, height: 14, inset: 0, thumb: 20 },
} as const;

/** The drawn control's height: the taller of the busy slot and the track with its thumb. */
export const controlHeight = (os: string): number => {
  const shape = os === "android" ? SWITCH_SHAPE.android : SWITCH_SHAPE.ios;
  return Math.max(BUSY_SLOT_SIZE, shape.height, shape.thumb);
};

/**
 * Holds a label to the lines it drew, on Android only. iOS reports just the lines that fit, so a
 * cap measured there would stay when text grows (Dynamic Type, a longer label, a narrower row).
 */
export const labelCap = (drawnHeight: number, os: string) =>
  os === "android" ? { maxHeight: drawnHeight } : undefined;

export const createStyles = (theme: Theme, os: string) => {
  const shape = os === "android" ? SWITCH_SHAPE.android : SWITCH_SHAPE.ios;
  // On Android the thumb is taller than the track; the margin keeps it inside the row's layout.
  const overhang = Math.max(0, (shape.thumb - shape.height) / 2);
  // Keep the thumb aligned when the off track's border is drawn: iOS absorbs it from its 2pt
  // padding; Android has 0 padding, so the thumb pulls back by -1.5pt.
  const outlinedInset = Math.max(0, shape.inset - DISABLED_TRACK_BORDER);
  const outlinedThumbOffset = Math.max(0, DISABLED_TRACK_BORDER - shape.inset);
  const colours = switchColours(theme);
  return StyleSheet.create({
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: theme.spacing["3"],
      paddingVertical: theme.spacing["2"],
    },
    // Once the label's first line is measured, the switch is placed level with it (Switch.tsx).
    rowFirstLine: { alignItems: "flex-start" },
    // From 150% text the switch goes under the words, which then take the row's whole width.
    rowStacked: { flexDirection: "column", alignItems: "stretch" },
    // The words take the room left by the switch and wrap at large text rather than clip.
    // At least the row's 48 less its padding, the words centred in it, so a one-line row still
    // sits in the middle of the touch target once the switch follows the first line.
    // minWidth 0 so the column never holds its content's width and squeezes the row.
    words: {
      flex: 1,
      minWidth: 0,
      gap: theme.spacing["1"],
      minHeight: theme.sizes["control.lg"] - 2 * theme.spacing["2"],
      justifyContent: "center",
    },
    // In a column the words keep their own height rather than share a zero basis.
    wordsStacked: { flex: 0 },
    control: {
      flexDirection: "row",
      alignItems: "center",
      gap: theme.spacing["2"],
    },
    controlStacked: { alignSelf: "flex-start", flexDirection: "row-reverse" },
    busySlot: {
      width: BUSY_SLOT_SIZE,
      height: BUSY_SLOT_SIZE,
      alignItems: "center",
      justifyContent: "center",
    },
    track: {
      width: shape.width,
      height: shape.height,
      borderRadius: shape.height / 2,
      padding: shape.inset,
      marginVertical: overhang,
      flexDirection: "row",
      alignItems: "center",
    },
    // On: the primary fill, the thumb at the end. Off: as web's, a hollow sunken track with the
    // input border and a dark thumb at the start, so off never reads as a filled (on) track.
    trackOn: { backgroundColor: colours.trackOn, justifyContent: "flex-end" },
    trackOff: {
      backgroundColor: colours.trackOffFill,
      borderWidth: DISABLED_TRACK_BORDER,
      borderColor: colours.trackOffEdge,
      padding: outlinedInset,
      justifyContent: "flex-start",
    },
    // Disabled on: neutral border track with a card thumb.
    trackDisabledOn: { backgroundColor: colours.disabledTrackOn, justifyContent: "flex-end" },
    // Disabled off: sunken hollow track with an outlined border so on and off stay distinct.
    trackDisabledOff: {
      backgroundColor: colours.disabledTrackOffFill,
      borderWidth: DISABLED_TRACK_BORDER,
      borderColor: colours.disabledTrackOffEdge,
      padding: outlinedInset,
      justifyContent: "flex-start",
    },
    thumb: {
      width: shape.thumb,
      height: shape.thumb,
      borderRadius: shape.thumb / 2,
      borderWidth: StyleSheet.hairlineWidth,
      backgroundColor: colours.thumb,
      borderColor: colours.thumbEdge,
    },
    // Pulled back by outlinedThumbOffset on Android, as the disabled-off thumb, for the border.
    thumbOff: {
      backgroundColor: colours.thumbOff,
      borderColor: colours.thumbOff,
      ...(outlinedThumbOffset > 0 && { marginHorizontal: -outlinedThumbOffset }),
    },
    // Give the card-coloured disabled-on thumb a 1.5pt strong-border edge on both platforms so
    // the thumb position stays distinct from both the pale neutral track and the page.
    thumbDisabledOn: {
      backgroundColor: colours.disabledThumbOn,
      borderWidth: DISABLED_TRACK_BORDER,
      borderColor: colours.disabledThumbOnEdge,
    },
    // Pull the thumb horizontally by outlinedThumbOffset on Android so the 1.5pt track border does
    // not shift it inward.
    thumbDisabledOff: {
      backgroundColor: colours.disabledThumbOff,
      borderColor: colours.disabledThumbOff,
      ...(outlinedThumbOffset > 0 && { marginHorizontal: -outlinedThumbOffset }),
    },
  });
};

/**
 * The switch's colours, as web's `Switch`: primary fill with a card thumb when on; when off a
 * sunken track with a `border.input` edge and a `text.secondary` thumb (both at least 3:1 against
 * the page in light and dark). Disabled-on uses
 * `status.neutral.border` with a `surface.card` thumb, quieter than enabled-on in both themes. Disabled controls are exempt from WCAG 1.4.11
 * non-text contrast, so the 3:1 UI contrast target does not apply to disabled states.
 */
const switchColours = (theme: Theme) => ({
  trackOn: theme.colors["primary.solid"],
  trackOffFill: theme.colors["surface.sunken"],
  trackOffEdge: theme.colors["border.input"],
  thumbOff: theme.colors["text.secondary"],
  thumb: theme.colors["surface.card"],
  // The thumb's edge, so it stays visible where it stands over the page (Android) or the track.
  thumbEdge: theme.colors["border.strong"],
  disabledTrackOn: theme.colors["status.neutral.border"],
  disabledTrackOffFill: theme.colors["surface.sunken"],
  disabledTrackOffEdge: theme.colors["border.strong"],
  disabledThumbOn: theme.colors["surface.card"],
  disabledThumbOnEdge: theme.colors["border.strong"],
  disabledThumbOff: theme.colors["border.strong"],
});
