import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** Settings' spacing (app redesign A9): the cards a section apart, the Motion card compact. */
export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    page: { gap: theme.spacing["6"] },
    // Web's motionCard on a phone: the heading over the switch, 8 apart, sized to its content.
    motion: { gap: theme.spacing["2"] },
  });
