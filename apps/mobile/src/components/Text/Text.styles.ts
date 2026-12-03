import type { ColorKey } from "@flump/tokens/native";
import type { ReactNode } from "react";
import { StyleSheet, type TextStyle } from "react-native";
import type { Theme } from "../../theme/ThemeProvider";
import { SHRINK_FLOOR, type TextStyleKey, textStyle } from "../../theme/textStyle";

/** The same colour names as the web `Text` (packages/ui Text.styles.ts), each a token. */
const TEXT_COLORS = {
  primary: "text.primary",
  secondary: "text.secondary",
  muted: "text.muted",
  onContrast: "text.onContrast",
  onHero: "text.onHero",
  /** The hero's figure (web's `text.heroFigure`): the dark ink on the light mint, mint in Midnight. */
  heroFigure: "text.heroFigure",
  /** Secondary text on a grained card (W1 spec 6, ruling 5): lifted in Midnight. */
  onCardSecondary: "text.onCard.secondary",
  positive: "status.positive.text",
  warning: "status.warning.text",
  danger: "status.danger.text",
  info: "status.info.text",
} as const satisfies Record<string, ColorKey>;

export type TextColor = keyof typeof TEXT_COLORS;

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    tabular: { fontVariant: ["tabular-nums"] },
    primary: { color: theme.colors[TEXT_COLORS.primary] },
    secondary: { color: theme.colors[TEXT_COLORS.secondary] },
    muted: { color: theme.colors[TEXT_COLORS.muted] },
    onContrast: { color: theme.colors[TEXT_COLORS.onContrast] },
    onHero: { color: theme.colors[TEXT_COLORS.onHero] },
    heroFigure: { color: theme.colors[TEXT_COLORS.heroFigure] },
    onCardSecondary: { color: theme.colors[TEXT_COLORS.onCardSecondary] },
    positive: { color: theme.colors[TEXT_COLORS.positive] },
    warning: { color: theme.colors[TEXT_COLORS.warning] },
    danger: { color: theme.colors[TEXT_COLORS.danger] },
    info: { color: theme.colors[TEXT_COLORS.info] },
  });

/**
 * The token text style at the theme's preview scale. At scale 1 (the app) this is the token style,
 * and the system text size scales it as usual.
 */
export function scaledTextStyle(key: TextStyleKey, theme: Theme): TextStyle {
  const base = textStyle(key);
  if (theme.textScale === 1) return base;
  return {
    ...base,
    fontSize: (base.fontSize as number) * theme.textScale,
    ...(base.lineHeight === undefined ? {} : { lineHeight: base.lineHeight * theme.textScale }),
  };
}

/**
 * `wholeWords`: one line per word at most, so a break can only fall between words, and a word too
 * wide for the line shrinks the text instead (React Native's `adjustsFontSizeToFit` shrinks until
 * the text fits that many lines). The floor is `fontSizes.sm` at the person's text size, as a
 * share of the size the text is drawn at: `drawnSize` where a style overrides the token's size (a
 * KPI figure in words at 24, not `numeric.kpi`'s 32), else the token's. A text at or under 14 never
 * shrinks. Null for anything but a string.
 */
export function wholeWordsFit(
  children: ReactNode,
  key: TextStyleKey,
  theme: Theme,
  drawnSize?: number,
): { numberOfLines: number; adjustsFontSizeToFit: true; minimumFontScale: number } | null {
  if (typeof children !== "string") return null;
  const words = children.trim().split(/\s+/).filter(Boolean).length;
  if (words === 0) return null;
  const size = drawnSize ?? (textStyle(key).fontSize as number);
  return {
    numberOfLines: words,
    adjustsFontSizeToFit: true,
    minimumFontScale: Math.max(SHRINK_FLOOR, Math.min(1, theme.fontSizes.sm / size)),
  };
}
