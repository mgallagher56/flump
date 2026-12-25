import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const BAR_HEIGHT = 8;
export const MONTHS_HEIGHT = 48;
/** A month with nothing in it still has a mark. */
export const LEAST_BAR = 3;
export const REST_OPACITY = { bar: 0.2, month: 0.4 } as const;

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
