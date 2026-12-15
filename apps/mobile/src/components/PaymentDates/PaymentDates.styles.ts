import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    body: { gap: theme.spacing["3"] },
    // The two dates one under the other, 12 apart: `body`'s gap, as when they sat in the card's body.
    deadlines: { gap: theme.spacing["3"] },
    deadline: { gap: theme.spacing["1"] },
  });
