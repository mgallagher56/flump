import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** "Mortgage estimates" sits at its own width under the page's line, as web's header action. */
export const createStyles = (_theme: Theme) =>
  StyleSheet.create({
    action: { alignSelf: "flex-start" },
  });
