import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** Spacing inside the cards on This phone. */
export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    motion: { gap: theme.spacing["2"] },
    // A row pads itself, so its label starts where the other cards' words do.
    row: {
      marginHorizontal: -theme.spacing["4"],
      marginVertical: -theme.spacing["2"],
    },
  });
