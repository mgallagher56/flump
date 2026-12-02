import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider";

/** Law 3: a list over eight rows keeps the rest behind a drawer (web's `VISIBLE_ROWS`). */
export const VISIBLE_ROWS = 8;

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["3"] },
    header: { flexDirection: "row", alignItems: "flex-start", gap: theme.spacing["3"] },
    // The heading and description wrap beside the tile at large text.
    headerText: { flex: 1, gap: theme.spacing["1"] },
  });
