import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** The page's outline actions sit at their own width, as the prototype draws "Edit". */
export const createStyles = (_theme: Theme) =>
  StyleSheet.create({
    action: { alignSelf: "flex-start" },
  });
