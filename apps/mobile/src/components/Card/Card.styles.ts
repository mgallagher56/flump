import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** `default` is the foreground card; `subtle` and `sunken` sit back for quiet blocks (as on web). */
export type CardSurface = "default" | "subtle" | "sunken";
/**
 * The web elevations that have a native shadow token today. `interactive` and `floating` need the
 * `cardHover` and `floating` shadows in `@flump/tokens/native`, and come with the first screen that
 * uses them.
 */
export type CardElevation = "none" | "resting";
export type CardPadding = "none" | "sm" | "md" | "lg";
/**
 * The redesign's card kinds (spec 2.1; web's W1 `Card`). `figure` is the figure and control card:
 * `surface.overlay` in Midnight and the medium depth shadow. `glass` is the section card that holds
 * neither a figure nor a control (Accounts' group cards, ruling 2): the glass fill and its shadow.
 */
export type CardVariant = "glass" | "figure";
/** The redesign's paper grain: `figure` is the fainter tile for a card holding a headline figure. */
export type CardGrain = "none" | "standard" | "figure";

/**
 * The tallest card drawn with its shadow, in points. React Native on iOS draws a box shadow as
 * layers the size of the box, and on a card of about 3,000 points the simulator drew them as black
 * and grey blocks over the words (the largest text sizes, 23 December 2026). That fits an image limit
 * of 8,192 pixels, about 2,730 points at three pixels a point; this is under it by a margin. Android
 * drops it too, so both draw one look: a card this tall is over two screens, its shadow hardly seen.
 */
export const TALLEST_SHADOWED = 2000;

/** The card's edge. The grain layer sits inside it, so its corners are this much tighter. */
const BORDER_WIDTH = 1;

/** Grain on a foreground card unless asked otherwise; a quiet block stays plain (spec 1.2). */
export const defaultGrain = (surface: CardSurface): CardGrain =>
  surface === "default" ? "standard" : "none";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: {
      borderRadius: theme.radii.panel,
      borderWidth: BORDER_WIDTH,
      borderColor: theme.colors.border,
    },
    figure: {
      // Spec 2.1 (a): the card surface in light, one step up (overlay) in Midnight.
      backgroundColor: theme.colors[theme.scheme === "dark" ? "surface.overlay" : "surface.card"],
    },
    glass: {
      backgroundColor: theme.colors["material.glass.fill"],
      borderColor: theme.colors["material.glass.border"],
    },
    subtle: { backgroundColor: theme.colors["surface.subtle"] },
    sunken: { backgroundColor: theme.colors["surface.sunken"] },
    figureShadow: { boxShadow: theme.shadows.depth },
    glassShadow: { boxShadow: theme.shadows.glass },
    /** Clips the grain to the card's corners, so the card itself needs no clip and keeps its shadow. */
    grainClip: {
      position: "absolute",
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      overflow: "hidden",
      borderRadius: theme.radii.panel - BORDER_WIDTH,
    },
    edge: { position: "absolute", top: 0, right: 0, left: 0, height: theme.spacing["1"] },
    /** Clips edge-to-edge rows (and their pressed shade) to the card's inner corners. */
    rowsClip: {
      overflow: "hidden",
      borderRadius: theme.radii.panel - BORDER_WIDTH,
      gap: theme.spacing["2"],
    },
    // Only for a card stretched past its rows: in a parent that does not stretch its children, a
    // growing child takes the height of the whole page instead, and the grain is then tiled over all of it.
    rowsFill: { flexGrow: 1 },
    padNone: { padding: theme.spacing["0"] },
    // The web sm is 12px; lg is 20px on a phone-width screen (it grows only from md up).
    padSm: { padding: theme.spacing["3"] },
    padMd: { padding: theme.spacing["density.cardPad"] },
    padLg: { padding: theme.spacing["5"] },
    gap: { gap: theme.spacing["2"] },
  });

export const PADDING_STYLE = {
  none: "padNone",
  sm: "padSm",
  md: "padMd",
  lg: "padLg",
} as const satisfies Record<CardPadding, string>;
