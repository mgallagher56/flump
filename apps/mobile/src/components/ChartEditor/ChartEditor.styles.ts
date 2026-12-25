import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["5"] },
    preview: { gap: theme.spacing["4"] },
    parts: { gap: theme.spacing["1"] },
    part: { flexDirection: "row", alignItems: "center", gap: theme.spacing["2"] },
    partLarge: { flexDirection: "column", alignItems: "stretch", gap: 0 },
    nested: { paddingLeft: theme.spacing["6"] },
    choice: { flexGrow: 1, flexShrink: 1, minWidth: 0 },
    single: { alignSelf: "flex-start" },
  });
