import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** Web's `LearnGuide`: sections apart, paragraphs closer, each link at its own width. */
export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    page: { gap: theme.spacing["6"] },
    section: { gap: theme.spacing["3"] },
    points: { gap: theme.spacing["2"] },
    point: { flexDirection: "row", gap: theme.spacing["2"] },
    pointText: { flex: 1 },
    related: { gap: theme.spacing["2"] },
    link: { alignSelf: "flex-start" },
  });
