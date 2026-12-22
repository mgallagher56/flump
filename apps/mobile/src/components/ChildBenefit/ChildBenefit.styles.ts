import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["4"] },
    /** A field with what belongs under it: Save under the number, a note under the income. */
    field: { gap: theme.spacing["2"] },
    action: { alignSelf: "flex-start" },
  });
