import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    tool: { gap: theme.spacing["6"] },
    drawers: { gap: theme.spacing["2"] },
    paragraphs: { gap: theme.spacing["2"] },
    /** The line and the pinned outcome, spaced as they are in the scrolling page. */
    held: { gap: theme.spacing["density.gap"] },
    guide: { alignSelf: "flex-start" },
    /** The tax year, the rates banner, the cards and any sentence under them. */
    outcome: { gap: theme.spacing["density.gap"] },
    badge: { flexDirection: "row" },
  });
