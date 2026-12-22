import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** The bar's heights in points: a line of steps (web's `ProgressBar` size `sm`) and a goal's bar. */
const BAR_HEIGHT = { sm: 6, md: 8 } as const;
export type FillBarSize = keyof typeof BAR_HEIGHT;

export const createStyles = (theme: Theme, size: FillBarSize) =>
  StyleSheet.create({
    track: {
      height: BAR_HEIGHT[size],
      borderRadius: theme.radii.full,
      overflow: "hidden",
      backgroundColor: theme.colors["border.subtle"],
    },
    // The whole track's width, scaled to the share from its left end.
    fill: {
      width: "100%",
      height: "100%",
      transformOrigin: "left",
      backgroundColor: theme.colors.primary,
    },
  });
