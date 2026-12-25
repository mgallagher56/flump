import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";
import { WAY_IN_COLUMN } from "../StatusMessage/StatusMessage.styles";

/** Web's sign-in page on a phone: the logo over one card, everything in it centred or full width. */
export const createStyles = (theme: Theme, tablet: boolean) =>
  StyleSheet.create({
    stack: { alignSelf: "stretch", alignItems: "center", gap: theme.spacing["5"] },
    card: WAY_IN_COLUMN,
    legal: tablet
      ? {
          flexDirection: "row",
          flexWrap: "wrap",
          justifyContent: "center",
          columnGap: theme.spacing["6"],
        }
      : { alignItems: "center" },
    otherPage: tablet ? { alignSelf: "center" } : {},
    content: { gap: theme.spacing["5"] },
    intro: { gap: theme.spacing["2"] },
    centred: { textAlign: "center" },
    actions: { gap: theme.spacing["3"] },
    divider: { flexDirection: "row", alignItems: "center", gap: theme.spacing["3"] },
    line: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: theme.colors.border },
  });
