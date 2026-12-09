import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** "Edit pay details" sits at its own width under the page's line, as Debt's "Add a debt". */
export const createStyles = (_theme: Theme) =>
  StyleSheet.create({
    action: { alignSelf: "flex-start" },
  });
