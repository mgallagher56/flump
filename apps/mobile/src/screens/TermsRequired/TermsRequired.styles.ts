import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";
import { WAY_IN_COLUMN } from "../StatusMessage/StatusMessage.styles";

/** One column of at most 560, centred on a tablet as every way-in screen (`WAY_IN_COLUMN`). */
export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    column: { ...WAY_IN_COLUMN, alignSelf: "center", gap: theme.spacing["5"] },
    top: { gap: theme.spacing["2"] },
    group: { gap: theme.spacing["3"] },
    ruled: { borderTopWidth: 1, borderTopColor: theme.colors["border.subtle"] },
  });
