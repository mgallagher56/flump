import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["density.gap"] },
    /** Read out, never seen: where a screen reader goes when the card it was on has gone. */
    heading: { position: "absolute", top: 0, left: 0, width: 1, height: 1 },
    actions: { gap: theme.spacing["2"] },
  });
