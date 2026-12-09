import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** The page's one primary button sits at its own width under the title, as web's header action. */
export const createStyles = (_theme: Theme) =>
  StyleSheet.create({
    action: { alignSelf: "flex-start" },
  });
