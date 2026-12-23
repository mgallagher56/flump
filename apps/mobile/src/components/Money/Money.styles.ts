import { StyleSheet } from "react-native";
import { SHRINK_FLOOR, textStyle } from "../../theme/textStyle";
import type { SizedTextStyle, TextStyleKey } from "../../theme/textStyle";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/**
 * `kpi`: a supporting figure (web's KpiCard value). `hero`: the one headline figure on the hero
 * card (web's HeroFigure value, `numeric.hero`). `lg`: a large figure elsewhere (the check-in).
 * `row`: a ledger row's amount (web's Budget `rowAmount`: the heading face, bold, 18 points).
 */
export type MoneySize = "sm" | "md" | "row" | "kpi" | "lg" | "hero";
/**
 * No danger colour on purpose: a debt is never red (plan section 2, look and words). `heroFigure`
 * is the hero card's own figure ink (web's `text.heroFigure`).
 */
export type MoneyColor = "primary" | "secondary" | "muted" | "heroFigure";

/** Token text styles, so the figure follows the phone's text size. */
export const SIZE_TEXT: Record<MoneySize, TextStyleKey> = {
  sm: "body.sm",
  md: "body.md",
  row: "heading.md",
  kpi: "numeric.kpi",
  lg: "heading.lg",
  hero: "numeric.hero",
};

/**
 * Web's KPI value on a phone: `numeric.kpi` stepped to `fontSizes.2xl` (KpiCard.styles: a 2-up card
 * and a full-width card on a phone both take the 2xl step), its line height and tracking kept in
 * proportion (1.2 and -0.02em). Every KPI figure, pounds or words, takes this one size.
 */
export function kpiStep(theme: Theme): SizedTextStyle {
  const token = textStyle("numeric.kpi");
  const base = token.fontSize;
  const size = theme.fontSizes["2xl"];
  const scale = theme.textScale;
  return {
    fontSize: size * scale,
    // Rounded to a hundredth: 38.4 x 24 / 32 is 28.799999... in floating point.
    lineHeight: (Math.round((token.lineHeight * size * 100) / base) / 100) * scale,
    letterSpacing: (token.letterSpacing * size) / base,
  };
}

/** The size a figure is drawn at, before the person's text size. */
function drawnSize(size: MoneySize, theme: Theme): number {
  return size === "kpi" ? theme.fontSizes["2xl"] : textStyle(SIZE_TEXT[size]).fontSize;
}

/**
 * How far a figure that cannot fit on one line may shrink: down to the smallest numeric token
 * (`numeric.sm`), as a share of its own size, and never under SHRINK_FLOOR, so at 200% text a figure
 * is never smaller than at the default size. A figure at that size or under never shrinks.
 */
export function fitScale(size: MoneySize, theme: Theme): number {
  return fitScaleFrom(drawnSize(size, theme));
}

/** `fitScale` for a figure drawn in another text style (a calculator's outcome), from its size. */
export function fitScaleFrom(fontSize: number): number {
  const toSmallest = textStyle("numeric.sm").fontSize / fontSize;
  return Math.max(SHRINK_FLOOR, Math.min(1, toSmallest));
}

/** Always tabular, so columns of figures line up (AGENTS.md section 2). */
export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    figure: { fontVariant: ["tabular-nums"] },
    kpi: kpiStep(theme),
  });
