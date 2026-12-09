import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** Web's ring: a 40 point box with a 16 point radius, as `ProgressRing.styles` draws it. */
export const RING_SIZE = 40;
export const RING_STROKE = 4;

export const createStyles = (_theme: Theme) =>
  StyleSheet.create({
    root: { alignSelf: "flex-start" },
    // Over the ring and the same size, so the count sits in its middle at any text size.
    count: {
      ...StyleSheet.absoluteFill,
      alignItems: "center",
      justifyContent: "center",
    },
  });
