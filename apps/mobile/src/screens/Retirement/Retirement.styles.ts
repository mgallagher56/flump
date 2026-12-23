import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** "Your plan details" keeps its lists a little apart; links sit at their own width, as web's. */
export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    details: { gap: theme.spacing["3"] },
    lines: { gap: theme.spacing["2"] },
    group: { gap: theme.spacing["1"] },
    link: { alignSelf: "flex-start" },
  });
