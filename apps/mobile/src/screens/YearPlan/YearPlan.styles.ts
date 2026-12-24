import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    controls: { gap: theme.spacing["4"] },
    yearsAhead: { alignSelf: "flex-start" },
    leftOver: { gap: theme.spacing["1"] },
  });
