import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["4"] },
    figures: { flexDirection: "row", flexWrap: "wrap", gap: theme.spacing["4"] },
    figuresStacked: { flexDirection: "column" },
    figure: { flexGrow: 1, flexShrink: 1, minWidth: theme.spacing["32"], gap: theme.spacing["1"] },
    lines: { gap: theme.spacing["2"] },
    link: { alignSelf: "flex-start" },
  });
