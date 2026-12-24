import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

const FIELD_WIDTH = 232;

export const createStyles = (theme: Theme, largeText: boolean) =>
  StyleSheet.create({
    base: { flexDirection: "row", flexWrap: "wrap", gap: theme.spacing["3"] },
    field: { flexGrow: 1, flexShrink: 1, flexBasis: largeText ? "100%" : FIELD_WIDTH },
    client: { flexBasis: "100%" },
  });
