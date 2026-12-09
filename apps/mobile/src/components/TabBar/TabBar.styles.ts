import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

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
/** The pill's padding on each side of a label beside its stamp (`spacing["1"]`); cells have 0 horizontal padding. */
const LABEL_PADDING = 4;
/**
 * The pill's padding on each side of a label alone, from 150% text (`spacing["2"]`): with no stamp
 * to widen it, the current tab's pill would otherwise touch its label (device check, 4 December 2026).
 */
const LABEL_ONLY_PADDING = 8;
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
  /** Skip the one-row layouts: a label wrapped in one row on the device (the backstop). */
  readonly skipOneRow?: boolean;
}

const FLOAT_EPSILON = 1e-6;

/** How a row's cells share its width: equal cells, or cells in proportion to their labels. */
export type RowCells = "equal" | "proportional";

interface TabRow {
  /** The items in this row, as indices into `labels`, in order. */
  readonly indices: ReadonlyArray<number>;
  readonly cells: RowCells;
}

export interface TabLayout {
  /**
   * `equal` and `proportional`: one row. `rows`: two rows (every tab still on screen). `scroll`:
   * one sideways-scrolling row, only when even two rows cannot hold the labels.
   */
  readonly mode: "equal" | "proportional" | "rows" | "scroll";
  readonly showIcons: boolean;
  /** Each tab's label width plus its pill padding (at least the 48 point target). */
  readonly labelWidths: ReadonlyArray<number>;
  /** The fixed rows to draw (empty when scrolling). */
  readonly rows: ReadonlyArray<TabRow>;
  /** The pill's padding on each side of its label. */
  readonly labelPadding: number;
}

/** Splits `count` tabs into two rows, the longer row first, then the other way round. */
function twoRowSplits(count: number): ReadonlyArray<ReadonlyArray<ReadonlyArray<number>>> {
  const indices = Array.from({ length: count }, (_, i) => i);
  const firstLengths = [...new Set([Math.ceil(count / 2), Math.floor(count / 2)])].filter(
    (n) => n > 0 && n < count,
  );
  return firstLengths.map((n) => [indices.slice(0, n), indices.slice(n)]);
}

/**
 * Picks the bar's layout. One row while it holds every label: equal cells when the longest label
 * fits every cell, proportional cells when the summed label widths fit. Otherwise two fixed rows
 * (three over two, else two over three), each row equal or proportional by the same rule, so every
 * tab stays on screen with no hidden tab to swipe to (device check, 4 December 2026). Only when
 * a row of two still cannot hold its labels does the bar scroll sideways. Uses measured
 * single-line widths once available; before measurement, adds headroom so a bar near a limit
 * takes the safer layout.
 */
export function tabLayout({
  labels,
  width,
  fontSize,
  textScale,
  measuredLabelWidths,
  skipOneRow = false,
}: TabLayoutInput): TabLayout {
  const showIcons = textScale < LABEL_ONLY_FROM;
  const labelPadding = showIcons ? LABEL_PADDING : LABEL_ONLY_PADDING;
  const hasMeasurements =
    measuredLabelWidths !== undefined &&
    measuredLabelWidths.length === labels.length &&
    measuredLabelWidths.every((w) => Number.isFinite(w) && w > 0);
  const labelWidths = hasMeasurements
    ? measuredLabelWidths.map((w) => Math.max(MIN_TAB_WIDTH, w + labelPadding * 2))
    : labels.map((label) =>
        Math.max(
          MIN_TAB_WIDTH,
          (label.length * fontSize * CHARACTER_WIDTH + labelPadding * 2) * SAFETY_MARGIN,
        ),
      );
  const fitEpsilon = hasMeasurements ? LABEL_FIT_EPSILON : 0;

  /** How a row of these tabs fits the bar, or `null` when it does not. */
  const fitRow = (indices: ReadonlyArray<number>): RowCells | null => {
    const widths = indices.map((i) => labelWidths[i] ?? 0);
    const longest = widths.reduce((max, w) => Math.max(max, w), 0);
    const total = widths.reduce((sum, w) => sum + w, 0);
    const threshold = hasMeasurements
      ? total + indices.length * fitEpsilon
      : Math.max(total * PRE_MEASURE_SCROLL_HEADROOM, total + indices.length * LABEL_FIT_EPSILON);
    if (threshold - width > FLOAT_EPSILON) {
      return null;
    }
    return (longest + fitEpsilon) * indices.length - width <= FLOAT_EPSILON
      ? "equal"
      : "proportional";
  };

  const all = labels.map((_, i) => i);
  const single = skipOneRow ? null : fitRow(all);
  if (single !== null) {
    return {
      mode: single,
      showIcons,
      labelWidths,
      rows: [{ indices: all, cells: single }],
      labelPadding,
    };
  }
  for (const split of twoRowSplits(labels.length)) {
    const rows: Array<TabRow> = [];
    for (const indices of split) {
      const cells = fitRow(indices);
      if (cells === null) {
        break;
      }
      rows.push({ indices, cells });
    }
    if (rows.length === split.length) {
      return { mode: "rows", showIcons, labelWidths, rows, labelPadding };
    }
  }
  return { mode: "scroll", showIcons, labelWidths, rows: [], labelPadding };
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
    // Two fixed rows at large text, stacked with a small gap so the pills never touch.
    rows: { gap: theme.spacing["1"] },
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
    // A label alone (from 150% text): more room either side, so the current pill clears its label.
    tabLabelOnly: { paddingHorizontal: theme.spacing["2"] },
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
