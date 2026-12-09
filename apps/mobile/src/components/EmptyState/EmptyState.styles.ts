import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { alignSelf: "stretch", gap: theme.spacing["3"], paddingVertical: theme.spacing["4"] },
    // The picture centred over the words, a little further from the heading than the words are
    // from each other (web's illustration slot: its margin under the gap).
    illustration: { alignSelf: "stretch", alignItems: "center", marginBottom: theme.spacing["2"] },
  });
