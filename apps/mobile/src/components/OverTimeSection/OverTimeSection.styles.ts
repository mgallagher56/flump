import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { alignSelf: "stretch", gap: theme.spacing["3"] },
    totalLine: { flexDirection: "row", flexWrap: "wrap", columnGap: theme.spacing["2"] },
    months: { gap: theme.spacing["4"] },
  });
