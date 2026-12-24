import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** A digit's or pound sign's width as a share of the text size, rounded up (a comma is narrower). */
const FIGURE_CHAR_WIDTH = 0.65;

/** The room a figure takes, in points, at a text scale: worked out, with no second layout pass to measure it. */
export const figureSize = (
  theme: Theme,
  textStyle: "label.md" | "label.sm",
  figure: string,
  textScale: number,
) => {
  const { fontSize, lineHeight } = theme.textStyles[textStyle];
  return {
    width: figure.length * fontSize * FIGURE_CHAR_WIDTH * textScale,
    height: lineHeight * textScale,
  };
};

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { position: "absolute", left: 0, right: 0, top: 0 },
    label: { position: "absolute", left: 0 },
    line: {
      position: "absolute",
      right: 0,
      height: StyleSheet.hairlineWidth,
      backgroundColor: theme.colors["chart.grid"],
    },
  });
