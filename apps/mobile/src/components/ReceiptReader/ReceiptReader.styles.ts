import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** The step under a chosen receipt, and the consent it opens in place. */
export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["2"], alignSelf: "stretch" },
    fact: { gap: theme.spacing["1"] },
    fill: { alignSelf: "flex-start" },
    buttons: { flexDirection: "row", flexWrap: "wrap", gap: theme.spacing["2"] },
  });
