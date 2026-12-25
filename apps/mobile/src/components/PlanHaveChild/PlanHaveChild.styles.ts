import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    result: { gap: theme.spacing["3"] },
    figures: { gap: theme.spacing["1"] },
    link: { alignSelf: "flex-start" },
  });
