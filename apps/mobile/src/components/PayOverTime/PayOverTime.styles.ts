import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";
import { payLineHeight } from "../PayLineChart/PayLineChart.styles";

const ONE_PAY_HEIGHT = 148;

/**
 * The room the card keeps while pay loads. With a line on its way: the pay and its change, the
 * line, the note on its scale, the list's toggle and "Add earlier pay", each on one line.
 */
export function loadingHeight(
  theme: Theme,
  { hasLine, width, textScale }: { hasLine: boolean; width: number; textScale: number },
): number {
  if (!hasLine) {
    return ONE_PAY_HEIGHT * textScale;
  }
  const words = (["heading.sm", "body.md", "body.sm"] as const).reduce(
    (sum, key) => sum + theme.textStyles[key].lineHeight * textScale,
    0,
  );
  const gaps = theme.spacing["1"] + theme.spacing["4"] * 4;
  const label = theme.textStyles["label.md"].lineHeight * textScale;
  const toggle = Math.max(theme.sizes["control.lg"], label);
  const button = Math.max(theme.sizes["control.lg"], label + theme.spacing["2"] * 2);
  return words + gaps + payLineHeight(theme, width, textScale) + toggle + button;
}

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["4"] },
    card: { gap: theme.spacing["4"] },
    words: { gap: theme.spacing["1"] },
    row: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: theme.spacing["3"],
      paddingVertical: theme.spacing["2"],
    },
    rowStacked: { flexDirection: "column", alignItems: "flex-start" },
    divided: { borderTopWidth: 1, borderTopColor: theme.colors["border.subtle"] },
    rowWords: { flexShrink: 1, gap: theme.spacing["1"] },
    add: { alignSelf: "flex-start" },
  });
