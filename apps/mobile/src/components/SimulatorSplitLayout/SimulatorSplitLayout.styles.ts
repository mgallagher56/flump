import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/**
 * Web's `SimulatorSplitLayout` (`packages/ui/src/patterns/SimulatorSplitLayout`): on a phone the
 * controls then the results in one column 16 apart (web's `gap: 4`); on a wide page the controls
 * in the left 5 (or 4) twelfths and the results in the rest, 24 apart (web's `gap: 6` from `lg`),
 * each column starting at the top.
 */
export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    stacked: { alignSelf: "stretch", gap: theme.spacing["4"] },
    split: {
      alignSelf: "stretch",
      flexDirection: "row",
      alignItems: "flex-start",
      gap: theme.spacing["6"],
    },
    column: { gap: theme.spacing["4"] },
    side: { flexShrink: 1, flexBasis: 0, minWidth: 0 },
    // Shares of the row's 12 twelfths: the controls' 5 and the results' 7, or 4 and 8.
    span4: { flexGrow: 4 },
    span5: { flexGrow: 5 },
    span7: { flexGrow: 7 },
    span8: { flexGrow: 8 },
  });
