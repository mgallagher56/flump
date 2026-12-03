import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider";

/** Each tab's stamp (spec 2.12): web's 32px seal, `IconTile`'s bottom bar size. */
export const SEAL_SIZE = 32 as const;

/** Web's bottom bar label: `label.sm`, semibold. */
export const LABEL_STYLE = "label.sm" as const;

/**
 * From this text scale the icons go and only the label names the tab, as web's bar at large text
 * (phone audit P19), so the bar does not take a quarter of the screen.
 */
const LABEL_ONLY_FROM = 1.5;

/**
 * Average width of a label character as a share of the font size at the selected semibold weight
 * (`fontWeight: "600"`), so every tab is estimated as if selected (any tab can be selected).
 */
const CHARACTER_WIDTH = 0.58;
/** The pill's padding on each side of a label (`spacing["1"]`); cells have 0 horizontal padding. */
const LABEL_PADDING = 4;
/** Minimum tab target width (`sizes["control.lg"]`). */
const MIN_TAB_WIDTH = 48;
/** Safety margin (10%) on estimated widths until onLayout measurements arrive. */
const SAFETY_MARGIN = 1.1;
/** Extra pre-measurement headroom so an unmeasured bar near the proportional limit chooses scroll. */
const PRE_MEASURE_SCROLL_HEADROOM = 1.1;
/**
 * Per-label Android rounding and font-hinting margin (4 pt): covers Yoga's pixel snapping on
 * horizontal padding (10.5 px per side at 420 dpi) and cell edges, rounded-down onLayout widths,
 * and Android TextLayoutManager's floor(width) line-fit check.
 */
export const LABEL_FIT_EPSILON = 4;
/** Unconstrained width for the hidden measuring row so labels never wrap against tablist width. */
const MEASURE_CANVAS_WIDTH = 10_000;

export interface TabLayoutInput {
  readonly labels: ReadonlyArray<string>;
  /** The bar's width in points. */
  readonly width: number;
  /** The label's font size at the current text scale. */
  readonly fontSize: number;
  readonly textScale: number;
  /** Measured single-line label widths from the hidden measuring row, if all labels have reported. */
  readonly measuredLabelWidths?: ReadonlyArray<number>;
}

const FLOAT_EPSILON = 1e-6;

export interface TabLayout {
  readonly mode: "equal" | "proportional" | "scroll";
  readonly showIcons: boolean;
  readonly labelWidths: ReadonlyArray<number>;
}

/**
 * Picks between three single-row layouts: equal cells when the longest label fits every tab,
 * proportional cells when the summed label widths fit without wrapping or clipping, and a
 * scrolling row otherwise. Uses measured single-line widths once available; before measurement,
 * adds headroom to the scroll threshold so a bar near the limit scrolls safely.
 */
export function tabLayout({
  labels,
  width,
  fontSize,
  textScale,
  measuredLabelWidths,
}: TabLayoutInput): TabLayout {
  const hasMeasurements =
    measuredLabelWidths !== undefined &&
    measuredLabelWidths.length === labels.length &&
    measuredLabelWidths.every((w) => Number.isFinite(w) && w > 0);
  const labelWidths = hasMeasurements
    ? measuredLabelWidths.map((w) => Math.max(MIN_TAB_WIDTH, w + LABEL_PADDING * 2))
    : labels.map((label) =>
        Math.max(
          MIN_TAB_WIDTH,
          (label.length * fontSize * CHARACTER_WIDTH + LABEL_PADDING * 2) * SAFETY_MARGIN,
        ),
      );
  const longest = labelWidths.reduce((max, w) => Math.max(max, w), 0);
  const totalWidth = labelWidths.reduce((sum, w) => sum + w, 0);
  const fitEpsilon = hasMeasurements ? LABEL_FIT_EPSILON : 0;
  const scrollThreshold = hasMeasurements
    ? totalWidth + labels.length * fitEpsilon
    : Math.max(
        totalWidth * PRE_MEASURE_SCROLL_HEADROOM,
        totalWidth + labels.length * LABEL_FIT_EPSILON,
      );
  const mode =
    scrollThreshold - width > FLOAT_EPSILON
      ? "scroll"
      : (longest + fitEpsilon) * labels.length - width <= FLOAT_EPSILON
        ? "equal"
        : "proportional";
  return { mode, showIcons: textScale < LABEL_ONLY_FROM, labelWidths };
}

export interface OverflowCueInput {
  readonly scroll: boolean;
  readonly scrollX: number;
  readonly viewportWidth: number;
  readonly contentWidth: number;
}

/** Which edges of a scrolling tab row have hidden tabs past them. */
interface OverflowCues {
  readonly left: boolean;
  readonly right: boolean;
}

export function overflowCues({
  scroll,
  scrollX,
  viewportWidth,
  contentWidth,
}: OverflowCueInput): OverflowCues {
  if (!scroll) {
    return { left: false, right: false };
  }
  return {
    left: scrollX > 1,
    right: contentWidth > 0 ? scrollX + viewportWidth < contentWidth - 1 : true,
  };
}

export interface ScrollTargetInput {
  readonly cellX: number;
  readonly cellWidth: number;
  readonly scrollX: number;
  readonly viewportWidth: number;
  readonly contentWidth: number;
  readonly edgePadding: number;
}

/**
 * Scroll offset that brings the active tab clear of the bar's edges and edge fades, or `null`
 * when it is already fully visible.
 */
export function scrollTargetForTab({
  cellX,
  cellWidth,
  scrollX,
  viewportWidth,
  contentWidth,
  edgePadding,
}: ScrollTargetInput): number | null {
  if (viewportWidth <= 0) {
    return null;
  }
  const leftInset = scrollX > 1 ? edgePadding : 0;
  const hasRightOverflow = contentWidth > 0 ? scrollX + viewportWidth < contentWidth - 1 : true;
  const rightInset = hasRightOverflow ? edgePadding : 0;
  const cellEnd = cellX + cellWidth;
  if (cellX >= scrollX + leftInset && cellEnd <= scrollX + viewportWidth - rightInset) {
    return null;
  }
  const effectiveContent = contentWidth > 0 ? contentWidth : cellEnd;
  const maxScroll = Math.max(0, effectiveContent - viewportWidth);
  const centred = cellX + cellWidth / 2 - viewportWidth / 2;
  return Math.max(0, Math.min(centred, maxScroll));
}

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    bar: {
      alignSelf: "stretch",
      backgroundColor: theme.colors["surface.card"],
      borderTopWidth: 1,
      borderTopColor: theme.colors.border,
      paddingTop: theme.spacing["1"],
      paddingBottom: theme.spacing["1"],
      paddingHorizontal: theme.spacing["1"],
    },
    tablist: { position: "relative", alignSelf: "stretch" },
    // One View per row and equal flex cells, never a wrapping row of percentage widths: Android
    // rounds each 20% cell to whole pixels, and five rounded up overran the bar and pushed the fifth
    // tab onto a second row at the normal size (device check, 26 November 2026).
    row: { flexDirection: "row" },
    scrollRow: { flexDirection: "row" },
    cell: { flex: 1, flexBasis: 0, alignItems: "stretch" },
    proportionalCell: { flexGrow: 1, flexShrink: 0, alignItems: "stretch" },
    scrollCell: { flexShrink: 0, alignItems: "stretch" },
    fade: { position: "absolute", top: 0, bottom: 0, width: theme.spacing["6"] },
    fadeLeft: { left: 0 },
    fadeRight: { right: 0 },
    tab: {
      alignItems: "center",
      justifyContent: "center",
      gap: theme.spacing["1"],
      paddingHorizontal: theme.spacing["1"],
      borderRadius: theme.radii.full,
    },
    // The current tab: web's `primary.subtle` pill with `primary` text, a shape as well as a colour,
    // raised with the nav pill's lit rim, primary edge and drop (spec 2.11, shared with the top bar),
    // and lit from the top by `gradients.tabCurrent` (TokenGradient, in TabBar.tsx).
    selected: { backgroundColor: theme.colors["primary.subtle"], boxShadow: theme.shadows.navPill },
    label: { color: theme.colors["text.secondary"], fontWeight: "600", textAlign: "center" },
    labelSelected: { color: theme.colors.primary },
    // Hidden measuring column: absolutely placed with an unconstrained width so each label
    // reports its natural single-line width via onLayout and onTextLayout without wrapping.
    measureRow: {
      position: "absolute",
      top: 0,
      left: 0,
      width: MEASURE_CANVAS_WIDTH,
      opacity: 0,
      alignItems: "flex-start",
    },
  });
