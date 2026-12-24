import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const RULE_WIDTH = { row: 1, tear: 2 } as const;
/** Dash and gap, as a printed form's. */
export const DASH = "4 3";

export const createStyles = (_theme: Theme) =>
  StyleSheet.create({ rule: { alignSelf: "stretch" } });
