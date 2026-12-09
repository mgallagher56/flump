import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/**
 * The sign-in screen on the same card as the other way-in screens (`StatusMessage`, A4): the name,
 * the tagline and the two ways in inside one card, at most 560 wide; the legal links under it.
 */
export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    stack: { alignSelf: "stretch", alignItems: "center", gap: theme.spacing["4"] },
    card: { alignSelf: "stretch", maxWidth: 560, width: "100%" },
    content: { gap: theme.spacing["3"] },
    actions: { gap: theme.spacing["3"], marginTop: theme.spacing["2"] },
    calculators: {
      gap: theme.spacing["1"],
      marginTop: theme.spacing["2"],
      paddingTop: theme.spacing["3"],
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: theme.colors["border.subtle"],
    },
    calculatorsNote: { textAlign: "center" },
    after: { alignSelf: "stretch", maxWidth: 560, width: "100%" },
  });
