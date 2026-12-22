import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { alignSelf: "stretch", gap: theme.spacing["4"] },
    change: { gap: theme.spacing["3"] },
    start: { alignSelf: "flex-start" },
    actions: { gap: theme.spacing["2"] },
  });
