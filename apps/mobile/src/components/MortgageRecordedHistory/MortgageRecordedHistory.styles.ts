import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    stack: { gap: theme.spacing["6"] },
    block: { gap: theme.spacing["3"] },
    figureLine: { flexDirection: "row", flexWrap: "wrap", columnGap: theme.spacing["2"] },
  });
