import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { alignSelf: "stretch", gap: theme.spacing["6"] },
    section: { gap: theme.spacing["3"] },
    /** "About" above "5.5 months". */
    result: { gap: theme.spacing["1"] },
  });
