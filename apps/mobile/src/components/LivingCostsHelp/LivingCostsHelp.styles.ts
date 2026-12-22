import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { alignSelf: "stretch", alignItems: "flex-start", gap: theme.spacing["2"] },
    link: { alignSelf: "flex-start" },
  });
