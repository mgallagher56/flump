import { StyleSheet } from "react-native";
import type { IconName } from "../../navigation/navItems";
import { textStyle } from "../../theme/textStyle";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";
import type { HeroChange } from "./HeroFigure";

/** Web's delta icons: an arrow up or down, a dash for no change. Never a colour for a fall. */
export const CHANGE_ICON: Record<HeroChange["direction"], IconName> = {
  up: "arrow-up",
  down: "arrow-down",
  flat: "minus",
};

/** How wide the label and change blocks are while loading, so they read as text, not a table. */
const LABEL_BLOCK_WIDTH = "40%";
const FIGURE_BLOCK_WIDTH = "60%";
const LINE_BLOCK_WIDTH = "50%";

/**
 * The loading blocks' heights: one line each of the label, the figure and the change line at the
 * current text size, so the hero that replaces them takes the same frame. A gallery preview draws
 * its own scale in place of the phone's, as `Text` does.
 */
export function skeletonHeights(theme: Theme, fontScale: number) {
  const scale = theme.textScale === 1 ? fontScale : theme.textScale;
  return {
    label: theme.textStyles["label.md"].lineHeight * scale,
    figure: textStyle("numeric.hero").lineHeight * scale,
    line: theme.textStyles["body.sm"].lineHeight * scale,
  };
}

/** The hero card's edge. The grain layer sits inside it, so its corners are this much tighter. */
const HERO_BORDER_WIDTH = 1;

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    /**
     * The hero card (W1 spec 2.3; web's `[data-hero-figure][data-tone="hero"]`): the hero surface
     * and edge, the tray's 24 point corners, web's 20 point padding and the mint glow. The shadow
     * stays on this view; the grain is clipped by its own layer, so nothing here clips.
     */
    hero: {
      alignSelf: "stretch",
      gap: theme.spacing["3"],
      padding: theme.spacing["5"],
      borderWidth: HERO_BORDER_WIDTH,
      borderRadius: theme.radii.tray,
      borderColor: theme.colors["border.hero"],
      backgroundColor: theme.colors["surface.hero"],
      boxShadow: theme.shadows.heroGlow,
    },
    grainClip: {
      position: "absolute",
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      overflow: "hidden",
      borderRadius: theme.radii.tray - HERO_BORDER_WIDTH,
    },
    /** The ordinary figure card (`Card`) for an unknown figure and while loading: layout only. */
    plain: { alignSelf: "stretch", gap: theme.spacing["3"] },
    group: { alignSelf: "stretch", gap: theme.spacing["1"] },
    /**
     * The estimate label (web's `slots.estimate`): a quiet outlined pill in the hero's own ink, so
     * it reads on the hero in both themes without a status colour.
     */
    estimate: {
      alignSelf: "flex-start",
      paddingHorizontal: theme.spacing["2"],
      paddingVertical: theme.spacing["0"],
      borderWidth: 1,
      borderRadius: theme.radii.full,
      borderColor: theme.colors["text.onHero"],
    },
    change: { flexDirection: "row", alignItems: "center", gap: theme.spacing["1"] },
    // Wraps beside the arrow at 200% text instead of running off a 320 point screen.
    changeText: { flexShrink: 1 },
    // Still blocks on the sunken surface: no shimmer, so Reduce Motion is met by construction.
    block: { borderRadius: theme.radii.sm, backgroundColor: theme.colors["surface.sunken"] },
    labelBlock: { width: LABEL_BLOCK_WIDTH },
    figureBlock: { width: FIGURE_BLOCK_WIDTH },
    lineBlock: { width: LINE_BLOCK_WIDTH },
    slotBlock: { alignSelf: "stretch" },
  });
