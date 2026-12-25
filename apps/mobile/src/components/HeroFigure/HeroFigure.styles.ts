import { StyleSheet } from "react-native";
import type { IconName } from "../../navigation/navItems";
import type { PageLayout } from "../../theme/pageColumn";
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

/** The rule over the hero's links is its own ink, faint: decoration, as the links are underlined. */
const FOOT_RULE_OPACITY = 0.3;

/** The hero card's edge. The grain layer sits inside it, so its corners are this much tighter. */
const HERO_BORDER_WIDTH = 1;

/**
 * Web's hero `WIDE_CARD` (30rem): from this inside width, in points at the normal text size, the
 * aside sits beside the figure. Divided by the text size, as web's rem follows the root font size,
 * so at large text the aside goes back under the figure rather than squeezing it.
 */
const ASIDE_BESIDE_FROM = 480;

/** The aside's share of the hero's width beside the figure; what it draws may stop short of it. */
const ASIDE_SHARE = 0.4;

/** The hero's width inside its padding and edge, on a page of this layout. */
const heroInside = (theme: Theme, layout: PageLayout): number =>
  layout.contentWidth - 2 * (theme.spacing["5"] + HERO_BORDER_WIDTH);

/**
 * Whether the hero's aside sits beside the figure: only on a wide page (tablet plan, piece 3) whose
 * hero is wide enough for both at this text size. Everywhere else, phones included, it goes where
 * the hero's children go. A gallery preview passes its own text scale, as `skeletonHeights`.
 */
export function asideBeside(theme: Theme, layout: PageLayout, fontScale: number): boolean {
  if (!layout.wide) {
    return false;
  }
  const scale = theme.textScale === 1 ? fontScale : theme.textScale;
  return heroInside(theme, layout) / scale >= ASIDE_BESIDE_FROM;
}

/**
 * How wide the hero's aside is on a wide page, in points: its share beside the figure, or the
 * hero's whole inside under it. What the loading state sizes the aside's room from (Home's trend
 * bars, with `trendFillHeight`), so the loaded aside takes the same height.
 */
export function asideWidth(theme: Theme, layout: PageLayout, fontScale: number): number {
  const inside = Math.max(0, heroInside(theme, layout));
  return asideBeside(theme, layout, fontScale) ? inside * ASIDE_SHARE : inside;
}

export const asideClearance = (theme: Theme, textScale: number) => ({
  paddingTop: theme.textStyles["label.md"].lineHeight * textScale + theme.spacing["2"],
});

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
    // Large text: a full round grows with the words' lines until its ends cut across them, so the
    // corners stop at a fixed size.
    estimateLarge: { borderRadius: theme.radii.xl },
    cornerAction: {
      alignItems: "center",
      justifyContent: "center",
      borderRadius: theme.radii.control,
    },
    figureRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      columnGap: theme.spacing["3"],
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
    // Web's hero `body`, `content` and `aside` on a wide card: the figure's block takes what the
    // aside leaves, the aside lines up at the end, and both sit on the bottom edge. The same three
    // boxes hold the hero everywhere, so crossing the beside rule (a turn, a Split View resize)
    // restyles them rather than drawing the hero afresh: an open working and a tapped bar stay.
    body: {
      flexDirection: "row",
      alignItems: "flex-end",
      justifyContent: "space-between",
      gap: theme.spacing["4"],
    },
    content: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0, gap: theme.spacing["3"] },
    aside: { width: `${ASIDE_SHARE * 100}%` as const, alignItems: "flex-end" },
    // The same boxes with the aside under the figure (a phone, a narrow page, large text): one
    // column with the hero's own gap, so each line sits where it did as the hero's own child.
    bodyUnder: { gap: theme.spacing["3"] },
    contentUnder: { gap: theme.spacing["3"] },
    asideUnder: {},
    footRule: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: theme.colors["text.onHero"],
      opacity: FOOT_RULE_OPACITY,
    },
    // The links' own height leaves room under their words, so the hero's padding gives some back.
    links: {
      flexDirection: "row",
      flexWrap: "wrap",
      columnGap: theme.spacing["6"],
      marginBottom: -theme.spacing["3"],
    },
    linksApart: { justifyContent: "space-between" },
    link: { justifyContent: "center" },
    linkWords: { textDecorationLine: "underline" },
  });
