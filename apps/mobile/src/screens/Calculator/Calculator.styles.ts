import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    tool: { gap: theme.spacing["6"] },
    drawers: { gap: theme.spacing["2"] },
    paragraphs: { gap: theme.spacing["2"] },
    /** The line and the pinned outcome, spaced as they are in the scrolling page. */
    held: { gap: theme.spacing["density.gap"] },
    guide: { alignSelf: "flex-start" },
  });
