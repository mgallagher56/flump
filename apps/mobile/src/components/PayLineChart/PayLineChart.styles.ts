import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";
import { AMOUNT_GAP, BLEED, TICK } from "../AccountLineChart/AccountLineChart.styles";
import { chartHeight } from "../ChartFigure/ChartFigure.styles";

export const DOT = 4.5;
export const INK = "chart.series5";

/** The whole panel's height before its line is known: an amount over the plot, its months under it. */
export function payLineHeight(theme: Theme, width: number, textScale: number): number {
  const label = theme.textStyles["label.sm"].lineHeight * textScale;
  const padding = theme.spacing["4"] * 2;
  const axis = theme.spacing["1"] + TICK + theme.spacing["1"] + label;
  return padding + AMOUNT_GAP + label + chartHeight(width - padding) + DOT + axis;
}

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    panel: {
      padding: theme.spacing["4"],
      borderRadius: theme.radii.lg,
      backgroundColor: theme.colors["surface.subtle"],
    },
    drawing: { position: "absolute", left: -BLEED, top: -BLEED },
    label: { position: "absolute" },
    axis: { marginTop: theme.spacing["1"] },
    words: { top: TICK + theme.spacing["1"] },
  });
