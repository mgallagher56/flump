import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/**
 * Web's standing notice sits just above the projection notice, as one block. The rate change link
 * sits at its own width, as web's link line.
 */
export const createStyles = (_theme: Theme) =>
  StyleSheet.create({
    standingNotice: { alignSelf: "stretch" },
    rateChangeLink: { alignSelf: "flex-start" },
  });
