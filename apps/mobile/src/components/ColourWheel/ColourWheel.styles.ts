import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

const MARK = 32;

/** The mark has two rings, so it shows on every colour. */
export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    mark: {
      position: "absolute",
      width: MARK,
      height: MARK,
      marginLeft: -MARK / 2,
      marginTop: -MARK / 2,
      borderRadius: theme.radii.full,
      borderWidth: 2,
      borderColor: theme.colors["text.primary"],
    },
    markFill: {
      flex: 1,
      borderRadius: theme.radii.full,
      borderWidth: 2,
      borderColor: theme.colors["surface.card"],
    },
  });
