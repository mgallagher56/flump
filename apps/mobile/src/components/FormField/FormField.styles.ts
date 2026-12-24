import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { alignSelf: "stretch", gap: theme.spacing["1"] },
    row: { flexDirection: "row", alignItems: "center", gap: theme.spacing["4"] },
    words: { flex: 1 },
  });
