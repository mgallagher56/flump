import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["density.gap"] },
    foot: { flexDirection: "row", flexWrap: "wrap", marginLeft: -theme.spacing["4"] },
    actions: { gap: theme.spacing["2"] },
  });
