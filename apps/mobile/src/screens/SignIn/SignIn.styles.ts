import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";
import { WAY_IN_COLUMN } from "../StatusMessage/StatusMessage.styles";

/**
 * The sign-in screen on the same card as the other way-in screens (`StatusMessage`, A4): the name,
 * the tagline and the two ways in inside one card, at most 560 wide, all centred on a tablet.
 */
export const createStyles = (theme: Theme, tablet: boolean) =>
  StyleSheet.create({
    stack: { alignSelf: "stretch", alignItems: "center", gap: theme.spacing["4"] },
    card: WAY_IN_COLUMN,
    content: { gap: theme.spacing["3"] },
    logo: tablet ? { alignSelf: "center" } : {},
    words: tablet ? { textAlign: "center" } : {},
    actions: { gap: theme.spacing["3"], marginTop: theme.spacing["2"] },
    calculators: {
      gap: theme.spacing["1"],
      marginTop: theme.spacing["2"],
      paddingTop: theme.spacing["3"],
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors["border.subtle"],
    },
    note: { textAlign: "center" },
    after: {
      ...WAY_IN_COLUMN,
      ...(tablet && {
        flexDirection: "row",
        flexWrap: "wrap",
        justifyContent: "center",
        columnGap: theme.spacing["6"],
      }),
    },
  });
