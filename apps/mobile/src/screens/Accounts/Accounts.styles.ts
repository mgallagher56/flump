import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider";

/** The page's opening, as web's `PageHeader` on a phone: the line under the title, then its one action. */
export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    intro: { gap: theme.spacing["3"], alignItems: "flex-start" },
  });
