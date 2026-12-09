import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["3"] },
    heading: { gap: theme.spacing["1"] },
    data: { gap: theme.spacing["3"], paddingTop: theme.spacing["2"] },
  });
