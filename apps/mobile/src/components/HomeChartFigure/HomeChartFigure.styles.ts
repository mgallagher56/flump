import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["4"] },
    words: { gap: theme.spacing["1"], alignItems: "flex-start" },
    all: { alignSelf: "flex-start" },
  });
