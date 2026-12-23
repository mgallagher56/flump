import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** A step dot's side, in points (web's `1.5` dots, doubled for the current one's width). */
const DOT = 6;

/** The tallest picture with its note, in points. */
const ART_HEIGHT = 288;

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    // The root and the words fill the screen, so the buttons stay at its foot from one step to the
    // next, as web's do (owner, 22 December 2026).
    root: { flexGrow: 1, gap: theme.spacing["4"] },
    // The brand at the start, Skip at the end.
    bar: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      flexWrap: "wrap",
      gap: theme.spacing["2"],
    },
    brand: { flexDirection: "row", alignItems: "center", gap: theme.spacing["2"] },
    // One height for the pictures, so the words under them start at one place.
    art: { minHeight: ART_HEIGHT, alignItems: "center", justifyContent: "center" },
    logo: { paddingVertical: theme.spacing["8"] },
    words: { flexGrow: 1, gap: theme.spacing["3"] },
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
    // Large text: a full round grows with the words' lines until its ends cut across them, so the
    // corners stop at a fixed size (as the tab bar's pill).
    chipLarge: { borderRadius: theme.radii.xl },
    picks: { gap: theme.spacing["2"] },
    // Back at the start, the way on at the end; stacked when the words need the width.
    actions: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "flex-end",
      gap: theme.spacing["3"],
      marginTop: "auto",
      paddingTop: theme.spacing["2"],
    },
    // The way straight in, over the way to the figures: both say more than a word.
    actionsStacked: { flexDirection: "column", flexWrap: "nowrap", justifyContent: "flex-end" },
    next: { flexGrow: 1 },
  });
