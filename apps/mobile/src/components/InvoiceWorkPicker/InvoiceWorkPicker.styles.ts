import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

const WORDS_WIDTH = 176;

export const createStyles = (theme: Theme, largeText: boolean) =>
  StyleSheet.create({
    base: { gap: theme.spacing["3"] },
    panel: {
      overflow: "hidden",
      borderRadius: theme.radii.lg,
      borderWidth: 1,
      borderColor: theme.colors["border.input"],
      backgroundColor: theme.colors["surface.card"],
    },
    header: {
      ...(largeText
        ? { flexDirection: "column" }
        : { flexDirection: "row", flexWrap: "wrap", alignItems: "center" }),
      justifyContent: "space-between",
      columnGap: theme.spacing["4"],
      paddingHorizontal: theme.spacing["3"],
      backgroundColor: theme.colors["surface.subtle"],
      borderBottomWidth: 1,
      borderBottomColor: theme.colors["border.subtle"],
    },
    words: largeText ? {} : { flexGrow: 1, flexBasis: WORDS_WIDTH },
    allWords: largeText ? {} : { flexGrow: 1, flexShrink: 1, minWidth: theme.spacing["32"] },
    count: { paddingVertical: theme.spacing["2"] },
    row: {
      ...(largeText
        ? { flexDirection: "column" }
        : { flexDirection: "row", flexWrap: "wrap", alignItems: "center" }),
      columnGap: theme.spacing["3"],
      paddingHorizontal: theme.spacing["3"],
      paddingBottom: largeText ? theme.spacing["3"] : 0,
    },
    divided: { borderTopWidth: 1, borderTopColor: theme.colors["border.subtle"] },
    figure: { marginLeft: "auto", fontVariant: ["tabular-nums"] },
    line: { padding: theme.spacing["3"] },
  });
