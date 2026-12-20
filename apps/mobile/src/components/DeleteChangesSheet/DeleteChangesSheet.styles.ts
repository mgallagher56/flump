import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    titles: { gap: theme.spacing["1"] },
    // A staged title is the person's own text and can be long: it wraps, whole words first.
    title: { fontWeight: "600" },
  });
