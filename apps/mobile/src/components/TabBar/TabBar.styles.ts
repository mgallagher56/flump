import { zIndex } from "@flump/tokens/native";
import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** Each tab's stamp (spec 2.12): web's 32px seal, `IconTile`'s bottom bar size. */
export const SEAL_SIZE = 32 as const;

/** Web's bottom bar label: `label.sm`, semibold. */
export const LABEL_STYLE = "label.sm" as const;

/**
 * The most a tab's label grows with the phone's text size. Past it, or once one row is full, the
 * label stops and holding the tab shows it at the person's own size (the preview in TabBar.tsx), as the phone's
 * own tab bars do, so the bar keeps one row with its icons (P3, 22 December 2026).
 */
const MAX_LABEL_SCALE = 1.5;
/** The least a label is drawn at, where a very narrow window cannot hold five at the design size. */
export const MIN_LABEL_SCALE = 0.8;
/** How much smaller the labels step when one wraps on the device. */
export const LABEL_SHRINK_STEP = 0.95;

/**
 * Average width of a label character as a share of the font size at the selected semibold weight
 * (`fontWeight: "600"`), so every tab is estimated as if selected (any tab can be selected).
 */
const CHARACTER_WIDTH = 0.58;
/** Safety margin (10%) on estimated widths until onLayout measurements arrive. */
const SAFETY_MARGIN = 1.1;
/** The pill's padding on each side of a label (`spacing["1"]`). */
const LABEL_PADDING = 4;
/** Above 100% text (`spacing["2"]`): a larger label needs more to clear the pill's round ends. */
const LARGE_LABEL_PADDING = 8;
/** Minimum tab target width (`sizes["control.lg"]`). */
const MIN_TAB_WIDTH = 48;
/**
 * Per-label Android rounding and font-hinting margin (4 pt): covers Yoga's pixel snapping on
 * horizontal padding (10.5 px per side at 420 dpi) and cell edges, rounded-down onLayout widths,
 * and Android TextLayoutManager's floor(width) line-fit check.
 */
const LABEL_FIT_EPSILON = 4;
/** Unconstrained width for the hidden measuring row so labels never wrap against tablist width. */
const MEASURE_CANVAS_WIDTH = 10_000;

const FLOAT_EPSILON = 1e-6;

/** What a tab needs beside its label's own width. */
const extraFor = (padding: number) => padding * 2 + LABEL_FIT_EPSILON;

export interface TabLayoutInput {
  readonly labels: ReadonlyArray<string>;
  /** The bar's width in points. */
  readonly width: number;
  /** The label's font size at 100% text. */
  readonly fontSize: number;
  /** The text size in force. */
  readonly textScale: number;
  /** Single-line label widths at 100% text from the hidden measuring row, once all have reported. */
  readonly measuredLabelWidths?: ReadonlyArray<number>;
}

export interface TabLayout {
  /** Equal cells while the longest label fits one, else cells in proportion to their labels. */
  readonly cells: "equal" | "proportional";
  /** The multiple of the design size every label is drawn at. */
  readonly labelScale: number;
  /** The width each tab needs: its label, padding and rounding margin, or the 48 point target. */
  readonly cellWidths: ReadonlyArray<number>;
}

/**
 * The largest scale at which these labels, each with `extra` beside it, share `width`. A tab whose
 * label is short keeps the 48 point target, which leaves the others less to share: those are taken
 * out (`growing` is the rest) until every tab left has more than the target.
 */
function largestScale(
  labelWidths: ReadonlyArray<number>,
  extra: number,
  width: number,
  growing = labelWidths,
): number {
  const kept = labelWidths.length - growing.length;
  const free = width - kept * MIN_TAB_WIDTH - growing.length * extra;
  const scale = free / growing.reduce((sum, label) => sum + label, 0);
  const still = growing.filter((label) => label * scale + extra >= MIN_TAB_WIDTH);
  return still.length === growing.length || still.length === 0
    ? scale
    : largestScale(labelWidths, extra, width, still);
}

/**
 * One row at every text size. The labels follow the text size up to `MAX_LABEL_SCALE` or to where
 * the row is full, whichever is first, all at the same size. Uses measured single-line widths once
 * available; before that, estimates with a margin.
 */
export function tabLayout({
  labels,
  width,
  fontSize,
  textScale,
  measuredLabelWidths,
}: TabLayoutInput): TabLayout {
  const labelWidths =
    measuredLabelWidths ??
    labels.map((label) => label.length * fontSize * CHARACTER_WIDTH * SAFETY_MARGIN);
  const wanted = Math.min(textScale, MAX_LABEL_SCALE);
  const roomy = largestScale(labelWidths, extraFor(LARGE_LABEL_PADDING), width);
  const large = textScale > 1 && roomy >= 1;
  const extra = extraFor(large ? LARGE_LABEL_PADDING : LABEL_PADDING);
  const labelScale = large
    ? Math.min(wanted, roomy)
    : Math.min(wanted, 1, Math.max(MIN_LABEL_SCALE, largestScale(labelWidths, extra, width)));
  const cellWidths = labelWidths.map((label) =>
    Math.max(MIN_TAB_WIDTH, label * labelScale + extra),
  );
  const longest = Math.max(...cellWidths);
  return {
    cells: longest * labels.length - width <= FLOAT_EPSILON ? "equal" : "proportional",
    labelScale,
    cellWidths,
  };
}

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    // The bar and the held tab's preview, with no padding of its own: a share of a height ("100%")
    // leaves the parent's padding out, so against the padded bar the preview sat over it.
    dock: { alignSelf: "stretch" },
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
    cell: { flex: 1, flexBasis: 0, alignItems: "stretch" },
    proportionalCell: { flexGrow: 1, flexShrink: 1, alignItems: "stretch" },
    tab: {
      alignItems: "center",
      justifyContent: "center",
      gap: theme.spacing["1"],
      paddingHorizontal: theme.spacing["1"],
    },
    // The current tab: web's `primary.subtle` pill with `primary` text, a shape as well as a colour,
    // raised with the nav pill's lit rim, primary edge and drop (spec 2.11, shared with the top bar),
    // and lit from the top by `gradients.tabCurrent` (TokenGradient, in TabBar.tsx).
    selected: { backgroundColor: theme.colors["primary.subtle"], boxShadow: theme.shadows.navPill },
    label: { color: theme.colors["text.secondary"], fontWeight: "600", textAlign: "center" },
    labelSelected: { color: theme.colors.primary },
    // The held tab's label at the person's own text size, centred over the bar and the page.
    previewArea: {
      position: "absolute",
      bottom: "100%",
      left: theme.spacing["4"],
      right: theme.spacing["4"],
      alignItems: "center",
      paddingBottom: theme.spacing["4"],
      zIndex: zIndex.overlay,
    },
    preview: {
      alignItems: "center",
      gap: theme.spacing["2"],
      paddingVertical: theme.spacing["4"],
      paddingHorizontal: theme.spacing["6"],
      borderRadius: theme.radii.lg,
      backgroundColor: theme.colors["surface.card"],
      boxShadow: theme.shadows.depth,
    },
    previewLabel: { textAlign: "center" },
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
