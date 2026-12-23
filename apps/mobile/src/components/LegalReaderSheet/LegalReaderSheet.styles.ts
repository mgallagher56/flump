import { StyleSheet } from "react-native";
import { MOBILE_WIDTH_STEPS } from "../../theme/pageColumn";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    page: { flex: 1, backgroundColor: theme.colors["surface.canvas"] },
    header: { flexDirection: "row", alignItems: "flex-start", gap: theme.spacing["3"] },
    close: {
      width: theme.spacing["12"],
      height: theme.spacing["12"],
      alignItems: "center",
      justifyContent: "center",
      borderRadius: theme.radii.full,
      borderWidth: 1,
      borderColor: theme.colors["border.subtle"],
    },
    closePressed: { backgroundColor: theme.colors["surface.subtle"] },
    title: { flex: 1, gap: theme.spacing["1"] },
    section: { gap: theme.spacing["2"], paddingTop: theme.spacing["3"] },
    line: { flexShrink: 1 },
    point: { flexDirection: "row", gap: theme.spacing["2"], paddingLeft: theme.spacing["1"] },
    strong: { fontWeight: "600", color: theme.colors["text.primary"] },
    // Underlined, so colour is not the only sign of a link inside running text.
    link: { color: theme.colors.primary, textDecorationLine: "underline" },
    foot: {
      alignSelf: "center",
      width: "100%",
      maxWidth: MOBILE_WIDTH_STEPS.tablet,
      paddingHorizontal: theme.spacing["page.gutter.sm"],
      paddingVertical: theme.spacing["3"],
      borderTopWidth: 1,
      borderTopColor: theme.colors["border.subtle"],
    },
  });
