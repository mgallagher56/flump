import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    sections: { paddingTop: theme.spacing["2"] },
    section: { gap: theme.spacing["3"] },
  });
