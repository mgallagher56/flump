import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/**
 * The two cards one under the other, 16 apart; on a wide page side by side as web's
 * `TaxReservePanel` from `lg`: "Your figures" in two fifths and the workings in three, 20 apart
 * (web's `gap: 5`), each as tall as its own content.
 */
export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["4"] },
    wide: { flexDirection: "row", alignItems: "flex-start", gap: theme.spacing["5"] },
    side: { flexShrink: 1, flexBasis: 0, minWidth: 0 },
    figures: { flexGrow: 2 },
    workings: { flexGrow: 3 },
    body: { gap: theme.spacing["3"] },
    link: { alignSelf: "flex-start" },
  });
