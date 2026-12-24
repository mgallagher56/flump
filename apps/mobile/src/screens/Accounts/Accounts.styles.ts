import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** The page's opening, as web's `PageHeader` on a phone: the line under the title, then its one action. */
export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    intro: { gap: theme.spacing["3"], alignItems: "flex-start" },
    // Web's netWorthAfter (AccountsGroupList.styles): the links, then the check-in, 8 apart.
    afterHero: { gap: theme.spacing["2"] },
    // Web's netWorthLinks: side by side when they fit, 16 apart.
    links: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      columnGap: theme.spacing["4"],
    },
    rowLink: {
      marginTop: -theme.spacing["density.rowPadY"],
      paddingRight: theme.spacing["4"],
    },
  });
