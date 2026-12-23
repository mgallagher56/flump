import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** Web's result column from `lg`: `minmax(0, 28rem)`, 448 points at the base 16. */
const BREATHING_ROOM_RESULT_MAX = 448;

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { alignSelf: "stretch", gap: theme.spacing["2"] },
    // The card then what it counts, 12 apart as the section's own content gap: the phone look.
    stack: { gap: theme.spacing["3"] },
    // On a wide page: side by side from the top, 24 apart (web's `gap: 6`).
    row: { flexDirection: "row", alignItems: "flex-start", gap: theme.spacing["6"] },
    resultColumn: { width: BREATHING_ROOM_RESULT_MAX, flexShrink: 1, minWidth: 0 },
    basisColumn: { flex: 1, minWidth: 0 },
    result: { gap: theme.spacing["0"] },
    basis: { gap: theme.spacing["1"] },
    line: { flexDirection: "row", alignItems: "center", gap: theme.spacing["3"] },
    // Large text: the balance or status goes under the name, so neither squeezes the other.
    lineStacked: { alignItems: "flex-start", gap: theme.spacing["1"] },
    lineName: { flex: 1 },
  });
