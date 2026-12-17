import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** A step dot's side, in points (web's `1.5` dots, doubled for the current one's width). */
const DOT = 6;

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    root: { gap: theme.spacing["4"] },
    // The brand at the start, Skip at the end.
    bar: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      flexWrap: "wrap",
      gap: theme.spacing["2"],
    },
    brand: { flexDirection: "row", alignItems: "center", gap: theme.spacing["2"] },
    art: { alignItems: "center", justifyContent: "center" },
    logo: { paddingVertical: theme.spacing["8"] },
    words: { gap: theme.spacing["3"] },
    counter: { flexDirection: "row", alignItems: "center", gap: theme.spacing["2"] },
    dots: { flexDirection: "row", alignItems: "center", gap: theme.spacing["1"] },
    dot: {
      width: DOT,
      height: DOT,
      borderRadius: theme.radii.full,
      backgroundColor: theme.colors["border.strong"],
    },
    // The current screen's dot: longer, in primary, as web's.
    dotCurrent: { width: DOT * 3, backgroundColor: theme.colors["primary.solid"] },
    chips: { flexDirection: "row", flexWrap: "wrap", gap: theme.spacing["2"] },
    chip: {
      paddingVertical: theme.spacing["1"],
      paddingHorizontal: theme.spacing["3"],
      borderRadius: theme.radii.full,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.colors["border.subtle"],
      backgroundColor: theme.colors["surface.card"],
    },
    // Back at the start, the way on at the end; stacked when the words need the width.
    actions: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "flex-end",
      gap: theme.spacing["3"],
      marginTop: theme.spacing["2"],
    },
    next: { flexGrow: 1 },
  });
