import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/**
 * Empty on purpose: the sheet's page brings its own styles and the cover is `SessionGate`'s. Kept
 * for the native file set.
 */
export const createStyles = (_theme: Theme) => StyleSheet.create({});
