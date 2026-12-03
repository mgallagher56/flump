import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider";
import { type FixedTextStyleKey, textStyle } from "../../theme/textStyle";

/** `kpi`: a supporting figure, as the two-figure strip on Home (web's `Money` size `kpi`). */
export type MoneySize = "sm" | "md" | "kpi" | "lg";
/**
 * No danger colour on purpose: a debt is never red (plan section 2, look and words). `heroFigure`
 * is the hero card's own figure ink (web's `text.heroFigure`).
 */
export type MoneyColor = "primary" | "secondary" | "muted" | "heroFigure";

/** Fixed token text styles, so the figure follows the phone's text size. */
export const SIZE_TEXT: Record<MoneySize, FixedTextStyleKey> = {
  sm: "body.sm",
  md: "body.md",
  kpi: "heading.md",
  lg: "heading.lg",
};

/**
 * How far a figure that cannot fit on one line may shrink: down to the smallest numeric token
 * (`numeric.sm`), as a share of its own size. A figure at that size or under never shrinks.
 */
export function fitScale(size: MoneySize): number {
  const own = textStyle(SIZE_TEXT[size]).fontSize as number;
  return Math.min(1, (textStyle("numeric.sm").fontSize as number) / own);
}

/** Always tabular, so columns of figures line up (AGENTS.md section 2). */
export const createStyles = (_theme: Theme) =>
  StyleSheet.create({
    figure: { fontVariant: ["tabular-nums"] },
  });
