import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: {
      gap: theme.spacing["2"],
      paddingHorizontal: theme.spacing["4"],
      paddingVertical: theme.spacing["density.rowPadY"],
    },
    divided: { borderTopWidth: 1, borderTopColor: theme.colors["border.subtle"] },
    line: {
      flexDirection: "row",
      alignItems: "center",
      gap: theme.spacing["3"],
      minHeight: theme.sizes["control.lg"],
    },
    // At large text the figure goes under the words, so neither is squeezed into splitting.
    lineStacked: { flexDirection: "column", alignItems: "stretch", gap: theme.spacing["1"] },
    words: { flex: 1, gap: theme.spacing["1"] },
    wordsStacked: { gap: theme.spacing["1"] },
    end: { alignItems: "flex-end", flexShrink: 0, gap: theme.spacing["1"] },
    endStacked: { gap: theme.spacing["1"] },
    figure: { fontVariant: ["tabular-nums"] },
    action: { alignSelf: "flex-start" },
    overAction: { paddingBottom: theme.spacing["2"] },
    underRow: {
      paddingHorizontal: theme.spacing["4"],
      paddingBottom: theme.spacing["density.rowPadY"],
    },
  });
