import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    section: { alignSelf: "stretch", gap: theme.spacing["4"] },
    setAside: { gap: theme.spacing["1"] },
    group: { gap: theme.spacing["2"] },
    start: { alignSelf: "flex-start" },
  });
