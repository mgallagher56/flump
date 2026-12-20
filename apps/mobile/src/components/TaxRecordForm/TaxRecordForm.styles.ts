import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["4"] },
    readOnly: { gap: theme.spacing["1"] },
    link: { alignSelf: "flex-start" },
    actions: { gap: theme.spacing["2"] },
    receipt: { gap: theme.spacing["2"] },
    receiptActions: { gap: theme.spacing["2"] },
  });
