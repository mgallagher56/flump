import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { alignSelf: "stretch", gap: theme.spacing["density.gap"] },
    band: { flexDirection: "row", alignItems: "stretch", gap: theme.spacing["density.gap"] },
    column: { flex: 1, minWidth: 0, gap: theme.spacing["density.gap"] },
    /** Shares what a taller column beside it leaves. */
    cell: { flexGrow: 1 },
  });
