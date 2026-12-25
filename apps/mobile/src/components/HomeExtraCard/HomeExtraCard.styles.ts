import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

const BAR_HEIGHT = 8;
export const MONTHS_HEIGHT = 48;
/** A month with nothing in it still has a mark. */
export const LEAST_BAR = 3;
export const REST_OPACITY = { month: 0.4 } as const;

/** The bar for how far along something is: what is done, over the whole way. */
export const bar = StyleSheet.create({
  base: { height: BAR_HEIGHT },
  track: { ...StyleSheet.absoluteFill, borderRadius: BAR_HEIGHT / 2, opacity: 0.2 },
  done: { height: BAR_HEIGHT, borderRadius: BAR_HEIGHT / 2 },
});

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["3"] },
    row: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "space-between",
      columnGap: theme.spacing["3"],
    },
    rowWords: { flexShrink: 1 },
    rows: { gap: theme.spacing["1"] },
  });
