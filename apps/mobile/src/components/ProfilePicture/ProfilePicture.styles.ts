import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const PICTURE_SIZE = 72;

export const createStyles = (theme: Theme, size: number) =>
  StyleSheet.create({
    circle: {
      alignItems: "center",
      backgroundColor: theme.colors["primary.solid"],
      borderColor: theme.colors.border,
      borderRadius: theme.radii.full,
      borderWidth: size < PICTURE_SIZE ? 1 : 2,
      flexShrink: 0,
      justifyContent: "center",
      minHeight: size,
      overflow: "hidden",
      width: size,
    },
    image: { bottom: 0, left: 0, position: "absolute", right: 0, top: 0 },
    initials: { color: theme.colors["primary.foreground"] },
  });
