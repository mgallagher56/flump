import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** The rows touch with a fine line between them, as `AccountGroup`'s. */
export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    rows: { gap: theme.spacing["0"] },
    beside: { flexDirection: "row", alignItems: "center" },
    row: { flex: 1 },
    // The button keeps the row's own 16 points from the card's edge.
    end: { marginRight: theme.spacing["4"] },
    // At large text it goes under the name, in line with it.
    under: { alignSelf: "flex-start", marginBottom: theme.spacing["3"] },
    divided: { borderTopWidth: 1, borderTopColor: theme.colors["border.subtle"] },
  });
