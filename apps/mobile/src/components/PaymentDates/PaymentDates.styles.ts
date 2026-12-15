import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    body: { gap: theme.spacing["3"] },
    // The two dates one under the other, 12 apart: the card's own gap, as when they sat in it.
    deadlines: { gap: theme.spacing["3"] },
    deadline: { gap: theme.spacing["1"] },
  });
