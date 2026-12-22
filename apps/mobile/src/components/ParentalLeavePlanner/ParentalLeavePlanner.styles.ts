import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    /** The outcome, the months and what follows them, stacked as the zone's own parts are. */
    results: { gap: theme.spacing["4"] },
    link: { alignSelf: "flex-start" },
  });
