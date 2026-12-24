import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    offer: { alignItems: "flex-start", gap: theme.spacing["2"] },
    start: { alignSelf: "flex-start" },
  });
