import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    benefits: { gap: theme.spacing["8"] },
    benefit: { gap: theme.spacing["4"] },
    chips: { flexDirection: "row", flexWrap: "wrap", gap: theme.spacing["2"] },
    chipsBlock: { gap: theme.spacing["2"] },
  });
