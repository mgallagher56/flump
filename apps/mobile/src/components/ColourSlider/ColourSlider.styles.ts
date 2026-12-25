import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const THUMB = 28;

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    root: { gap: theme.spacing["1"] },
    // The whole height takes a finger, though the track is thin. The thumb hangs over each end.
    control: {
      height: theme.sizes.touch,
      justifyContent: "center",
      marginHorizontal: THUMB / 2,
    },
    track: {
      height: theme.spacing["2"],
      marginHorizontal: -THUMB / 2,
      borderRadius: theme.radii.full,
      overflow: "hidden",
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
