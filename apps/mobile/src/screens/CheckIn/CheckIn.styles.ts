import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** How far the next account's card travels as it arrives, in points (web's `slideInRight`). */
export const STEP_TRAVEL = 24;

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    section: { gap: theme.spacing["3"], alignSelf: "stretch" },
    head: { gap: theme.spacing["1"] },
    calculated: { gap: theme.spacing["2"], alignItems: "flex-start" },
    // Buttons stack, full width: at 200% text or 320 points wide two side by side would clip.
    actions: { gap: theme.spacing["2"], alignSelf: "stretch" },
    nav: { flexDirection: "row", flexWrap: "wrap", gap: theme.spacing["2"] },
  });
