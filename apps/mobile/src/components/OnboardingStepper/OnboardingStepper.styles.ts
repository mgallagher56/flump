import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";
import { LARGE_TEXT_SCALE } from "../../theme/useTextScale";

const SEGMENT = 20;

export const createStyles = (theme: Theme, textScale: number) =>
  StyleSheet.create({
    // Wraps at large text, the way out on its own row under the steps.
    bar: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      columnGap: theme.spacing["2"],
    },
    back: {
      width: theme.sizes["control.lg"],
      minHeight: theme.sizes["control.lg"],
      marginLeft: -theme.spacing["3"],
      alignItems: "center",
      justifyContent: "center",
    },
    progress: {
      flexGrow: 1,
      flexShrink: 1,
      minWidth: theme.spacing["24"] * Math.min(textScale, LARGE_TEXT_SCALE),
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      columnGap: theme.spacing["2"],
    },
    segments: { flexDirection: "row", gap: theme.spacing["1"] },
    segment: {
      width: SEGMENT,
      minHeight: theme.spacing["1"],
      borderRadius: theme.radii.full,
      backgroundColor: theme.colors["border.strong"],
      opacity: 0.35,
    },
    filled: { backgroundColor: theme.colors.primary, opacity: 1 },
  });
