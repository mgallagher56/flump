import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** Web's rule under a section header: 2px in `border.section`, as `SectionHeader`'s. */
const RULE_WIDTH = 2;

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: { alignSelf: "stretch", gap: theme.spacing["3"] },
    // `SectionHeader`'s look: the tile, then the title over one line, on the section rule.
    header: {
      alignSelf: "stretch",
      flexDirection: "row",
      alignItems: "flex-start",
      gap: theme.spacing["3"],
    },
    ruled: {
      paddingBottom: theme.spacing["3"],
      borderBottomWidth: RULE_WIDTH,
      borderBottomColor: theme.colors["border.section"],
    },
    text: { flex: 1, gap: theme.spacing["1"] },
    titleRow: { flexDirection: "row", alignItems: "center", gap: theme.spacing["2"] },
    // `CollapsibleDrawer`'s toggle: the words, then the one chevron.
    toggle: { flexShrink: 1, flexDirection: "row", alignItems: "center", gap: theme.spacing["2"] },
    title: { flexShrink: 1 },
    down: { transform: [{ rotate: "90deg" }] },
    up: { transform: [{ rotate: "-90deg" }] },
    content: { alignSelf: "stretch", gap: theme.spacing["3"] },
    // Closed content stays mounted, so what was typed survives, and is hidden from everyone.
    hidden: { display: "none" },
  });
