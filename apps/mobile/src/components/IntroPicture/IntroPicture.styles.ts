import { durations, easings } from "@flump/tokens/native";
import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/**
 * The note's entrance, from the motion tokens, as web's: the arrow arrives after `slow`, the note
 * after `scene`, the toast after `draw`, each over `slow` on the `settle` ease. Under reduced motion
 * the final frame shows at once.
 */
export const TIP_MOTION = {
  arrowDelay: durations.slow,
  noteDelay: durations.scene,
  toastDelay: durations.draw,
  duration: durations.slow,
  easing: easings.settle,
} as const;

/** How far the note rises into place, in points. */
export const TIP_RISE = 8;

/** The drawn arrow's box, in points: lucide-like strokes on a 60 by 40 grid, as web's. */
export const ARROW_BOX = { width: 40, height: 28 } as const;

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    root: { alignSelf: "stretch", alignItems: "center", gap: theme.spacing["2"] },
    scene: { alignSelf: "stretch", alignItems: "center" },
    // The note sits under the scene's foot, the arrow rising into the scene to point at its total.
    tipRow: {
      alignSelf: "stretch",
      alignItems: "flex-end",
      marginTop: -theme.spacing["2"],
      paddingRight: theme.spacing["4"],
    },
    arrow: { marginRight: theme.spacing["12"] },
    note: {
      maxWidth: theme.spacing["32"] + theme.spacing["24"],
      marginTop: theme.spacing["1"],
      paddingVertical: theme.spacing["2"],
      paddingHorizontal: theme.spacing["3"],
      borderRadius: theme.radii.lg,
      backgroundColor: theme.colors["surface.contrast"],
    },
    toast: {
      flexDirection: "row",
      alignItems: "center",
      alignSelf: "stretch",
      gap: theme.spacing["2"],
      marginTop: -theme.spacing["6"],
      marginHorizontal: theme.spacing["2"],
      paddingVertical: theme.spacing["2"],
      paddingHorizontal: theme.spacing["3"],
      borderRadius: theme.radii.lg,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors["border.subtle"],
      backgroundColor: theme.colors["surface.overlay"],
    },
    toastText: { flexShrink: 1 },
    // Stamps instead of a scene: two to a row, with room round them.
    tiles: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "center",
      gap: theme.spacing["4"],
      paddingVertical: theme.spacing["6"],
    },
  });
