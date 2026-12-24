import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { alignSelf: "stretch", gap: theme.spacing["6"] },
    intro: { gap: theme.spacing["2"] },
    group: { gap: theme.spacing["2"] },
    fixed: { gap: theme.spacing["0"], paddingVertical: theme.spacing["2"] },
  });
