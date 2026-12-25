import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    root: { gap: theme.spacing["3"] },
    link: { alignSelf: "flex-start" },
  });
