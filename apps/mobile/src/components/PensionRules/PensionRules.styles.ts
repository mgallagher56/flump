import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    list: { gap: theme.spacing["2"], paddingTop: theme.spacing["2"] },
    item: { flexDirection: "row", gap: theme.spacing["2"] },
    line: { flex: 1 },
  });
