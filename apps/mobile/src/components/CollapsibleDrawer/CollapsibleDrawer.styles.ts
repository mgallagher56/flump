import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    // 16px from the toggle to what opens, as web's quiet drawer, so the content reads as its own
    // block rather than sitting on the toggle (owner, 10 December 2026).
    base: { alignSelf: "stretch", gap: theme.spacing["4"] },
    body: { alignSelf: "stretch", gap: theme.spacing["2"] },
    inset: { paddingHorizontal: theme.spacing["4"], marginVertical: theme.spacing["0"] },
  });
