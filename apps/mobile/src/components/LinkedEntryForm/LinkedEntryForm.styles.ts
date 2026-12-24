import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { alignSelf: "stretch", gap: theme.spacing["4"] },
    start: { alignSelf: "flex-start" },
    group: { gap: theme.spacing["2"] },
    actions: { gap: theme.spacing["2"] },
  });
