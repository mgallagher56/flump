import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    input: { color: theme.colors["text.primary"] },
    // A 1 point clipped box out of the flow, and see-through so TalkBack does not stop on it.
    hidden: {
      position: "absolute",
      width: 1,
      height: 1,
      margin: -1,
      padding: 0,
      overflow: "hidden",
      opacity: 0,
    },
  });
