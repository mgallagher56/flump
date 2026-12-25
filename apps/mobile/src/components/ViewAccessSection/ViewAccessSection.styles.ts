import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { gap: theme.spacing["density.gap"], alignSelf: "stretch" },
    /** One access's name over what kind of person it is, close together. */
    who: { gap: theme.spacing["1"] },
    sees: { gap: theme.spacing["1"] },
    ended: { gap: theme.spacing["density.gap"] },
  });
