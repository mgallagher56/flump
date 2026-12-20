import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    plan: { gap: theme.spacing["1"] },
    action: { alignSelf: "stretch" },
  });
