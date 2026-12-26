import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const THUMB = 28;

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    root: { gap: theme.spacing["1"] },
    // The whole height takes a finger, though the track is thin.
    control: { height: theme.sizes.touch, justifyContent: "center" },
    track: { height: theme.spacing["2"], borderRadius: theme.radii.full, overflow: "hidden" },
    // Where the thumb's middle can go: it stops at the track's ends.
    rail: {
      position: "absolute",
      top: (theme.spacing["2"] - THUMB) / 2,
      left: THUMB / 2,
      right: THUMB / 2,
      height: THUMB,
    },
    thumb: {
      position: "absolute",
      width: THUMB,
      height: THUMB,
      marginLeft: -THUMB / 2,
      borderRadius: theme.radii.full,
      borderWidth: 2,
      borderColor: theme.colors.primary,
      backgroundColor: theme.colors["surface.card"],
      boxShadow: theme.shadows.card,
    },
  });
