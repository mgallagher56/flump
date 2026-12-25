import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** Clear view's own layout: the rest is its components'. */
export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    /** One of the three main figures: its name, the figure and what it means. */
    figure: { gap: theme.spacing["1"] },
    /** A list and what belongs to it, under its heading. */
    section: { gap: theme.spacing["3"] },
    /** The way back to Full view, as wide as its words. */
    switch: { gap: theme.spacing["2"], alignItems: "flex-start" },
  });
