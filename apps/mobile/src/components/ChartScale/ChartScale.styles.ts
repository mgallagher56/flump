import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** A digit's, pound sign's or small letter's width in hundredths of the text size, rounded up. */
const CHAR_WIDTH = 65;
/** The widest letters: a capital, m and w. */
const WIDE_CHAR_WIDTH = 95;
const SPACE_WIDTH = 35;

const charWidth = (char: string): number =>
  char === " " ? SPACE_WIDTH : /[A-Zmw]/.test(char) ? WIDE_CHAR_WIDTH : CHAR_WIDTH;

/** The room a figure or a few words take, in points, at a text scale: worked out, with no second layout pass to measure it. */
export const figureSize = (
  theme: Theme,
  textStyle: "body.md" | "label.md" | "label.sm",
  figure: string,
  textScale: number,
) => {
  const { fontSize, lineHeight } = theme.textStyles[textStyle];
  return {
    width:
      (Array.from(figure).reduce((sum, char) => sum + charWidth(char), 0) * fontSize * textScale) /
      100,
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
