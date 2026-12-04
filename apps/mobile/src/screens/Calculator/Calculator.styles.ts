import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    tool: { gap: theme.spacing["6"] },
    drawers: { gap: theme.spacing["2"] },
    paragraphs: { gap: theme.spacing["2"] },
    guide: { alignSelf: "flex-start" },
  });
