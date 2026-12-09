import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** Actions sit at their own width, as web's; the retirement and £100,000 lines keep a small gap. */
export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    action: { alignSelf: "flex-start" },
    retirement: { gap: theme.spacing["1"] },
    trap: { gap: theme.spacing["2"] },
  });
