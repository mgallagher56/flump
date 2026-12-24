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

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    row: {
      alignSelf: "stretch",
      flexDirection: "row",
      flexWrap: "wrap",
      gap: theme.spacing["3"],
    },
    panelLine: { width: "100%" },
    column: { alignSelf: "stretch", flexDirection: "column", gap: theme.spacing["3"] },
    // Side by side the cells share the width evenly; stacked each takes the full width.
    cellInRow: { flex: 1, flexBasis: 0 },
    // Four on a phone: two at 40% share a line and grow to fill it; a third does not fit.
    cellHalf: { flexGrow: 1, flexShrink: 1, flexBasis: "40%" },
    cellStacked: { alignSelf: "stretch" },
    // Web's KpiCard: content from the top, and the group takes the card's spare height so the
    // caption sits at the bottom and captions line up across the strip (kpiFoot, kpiSubtext mt auto).
    group: { gap: theme.spacing["1"], flexGrow: 1 },
    caption: { marginTop: "auto" },
    // A figure in words ("December 2028") at the same size as one in pounds (web: one value style).
    figureWords: kpiStep(theme),
    prompt: { alignSelf: "stretch", alignItems: "flex-start" },
  });
