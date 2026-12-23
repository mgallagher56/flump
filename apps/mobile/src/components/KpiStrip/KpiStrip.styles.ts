import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";
import { LARGE_TEXT_SCALE } from "../../theme/useTextScale";
import { kpiStep } from "../Money/Money.styles";

/**
 * From this text size up (150%) the two cards stack, so 200% text is never clipped. Below it they
 * sit side by side at any phone width, 320 points included (STYLE-GUIDE section 12, `KpiStrip`).
 * Stacking at large text is a recorded difference from web (CROSS-PLATFORM section 5).
 */
const STACK_FROM_FONT_SCALE = LARGE_TEXT_SCALE;

/** Whether the cards sit one above the other. A gallery preview passes its own text scale. */
export function stacks(theme: Theme, fontScale: number): boolean {
  const scale = theme.textScale === 1 ? fontScale : theme.textScale;
  return scale >= STACK_FROM_FONT_SCALE;
}

/**
 * The loading blocks' heights: one line each of the label, the figure and the caption at the
 * current text size, so the cells that replace them take the same frame (as `HeroFigure`).
 */
export function skeletonHeights(theme: Theme, fontScale: number) {
  const scale = theme.textScale === 1 ? fontScale : theme.textScale;
  return {
    label: theme.textStyles["label.md"].lineHeight * scale,
    // The KPI figure's line at web's phone step (Money's `kpiStep`), at this text size.
    figure: (kpiStep(theme).lineHeight / theme.textScale) * scale,
    caption: theme.textStyles["body.sm"].lineHeight * scale,
  };
}

const LABEL_BLOCK_WIDTH = "70%";
const FIGURE_BLOCK_WIDTH = "50%";
const CAPTION_BLOCK_WIDTH = "60%";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    row: { alignSelf: "stretch", flexDirection: "row", gap: theme.spacing["3"] },
    column: { alignSelf: "stretch", flexDirection: "column", gap: theme.spacing["3"] },
    // Side by side the cells share the width evenly; stacked each takes the full width.
    cellInRow: { flex: 1, flexBasis: 0 },
    // Four on a phone: the row wraps after two. Two at 40% share a line and grow to fill it; a third
    // does not fit.
    wrap: { flexWrap: "wrap" },
    cellHalf: { flexGrow: 1, flexShrink: 1, flexBasis: "40%" },
    cellStacked: { alignSelf: "stretch" },
    // Web's KpiCard: content from the top, and the group takes the card's spare height so the
    // caption sits at the bottom and captions line up across the strip (kpiFoot, kpiSubtext mt auto).
    group: { gap: theme.spacing["1"], flexGrow: 1 },
    caption: { marginTop: "auto" },
    // A figure in words ("December 2028") at the same size as one in pounds (web: one value style).
    figureWords: kpiStep(theme),
    prompt: { alignSelf: "stretch", alignItems: "flex-start" },
    // Still blocks on the sunken surface: no shimmer, so Reduce Motion is met by construction.
    block: { borderRadius: theme.radii.sm, backgroundColor: theme.colors["surface.sunken"] },
    labelBlock: { width: LABEL_BLOCK_WIDTH },
    figureBlock: { width: FIGURE_BLOCK_WIDTH },
    captionBlock: { width: CAPTION_BLOCK_WIDTH },
  });
