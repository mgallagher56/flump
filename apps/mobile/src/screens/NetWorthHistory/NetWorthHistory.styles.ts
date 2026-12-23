import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** The page's one primary button sits at its own width under the title, as web's header action. */
export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    details: { gap: theme.spacing["page.section"] },
    links: { flexDirection: "row", flexWrap: "wrap", columnGap: theme.spacing["4"] },
    action: { alignSelf: "flex-start" },
  });
