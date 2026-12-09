import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["3"] },
    manage: { alignSelf: "flex-start" },
    card: { gap: theme.spacing["3"] },
    list: { gap: theme.spacing["2"] },
    item: { gap: theme.spacing["1"] },
  });
