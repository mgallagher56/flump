import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["4"] },
    row: { gap: theme.spacing["3"] },
    start: { alignSelf: "flex-start" },
    actions: { gap: theme.spacing["2"] },
  });
