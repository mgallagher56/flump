import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const PICTURE_HEIGHT = 96;

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    area: { gap: theme.spacing["3"], paddingTop: theme.spacing["2"] },
    kind: {
      gap: theme.spacing["3"],
      padding: theme.spacing["4"],
      borderRadius: theme.radii.lg,
      borderWidth: 1,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors["surface.card"],
      overflow: "hidden",
    },
    still: { backgroundColor: theme.colors["surface.subtle"] },
    picture: { minHeight: PICTURE_HEIGHT, alignItems: "center", justifyContent: "center" },
    words: { gap: theme.spacing["1"], alignItems: "flex-start" },
    plus: { alignSelf: "flex-start" },
  });
