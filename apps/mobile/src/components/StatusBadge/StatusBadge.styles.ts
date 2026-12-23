import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/**
 * `neutral` for a plain fact ("Left out of net worth"); `info` for a note ("Calculated");
 * `positive` for something done ("Saved") and `warning` for something that has lapsed ("Expired"),
 * as web's `StatusBadge` of an import. Each pair is the status token set, checked for contrast.
 */
export type StatusBadgeTone = "neutral" | "info" | "positive" | "warning";

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    // Never wider than its row: at 200% text on a 320 point screen the words wrap inside the pill,
    // whole, in place of running past the card's edge (S13 device check, the what-if chip).
    base: {
      alignSelf: "flex-start",
      maxWidth: "100%",
      flexShrink: 1,
      borderWidth: 1,
      borderRadius: theme.radii.full,
      paddingHorizontal: theme.spacing["2"],
      paddingVertical: theme.spacing["0"],
    },
    // Large text: a full round grows with the words' lines until its ends cut across them, so the
    // corners stop at a fixed size (as the tab bar's pill).
    large: { borderRadius: theme.radii.xl },
    // With a mark: the mark and the words on one line, the mark centred on them.
    withIcon: { flexDirection: "row", alignItems: "center", gap: theme.spacing["1"] },
    // The words take what the mark leaves and wrap between words; never cut off.
    label: { flexShrink: 1 },
    neutral: {
      backgroundColor: theme.colors["status.neutral.bg"],
      borderColor: theme.colors["status.neutral.border"],
    },
    info: {
      backgroundColor: theme.colors["status.info.bg"],
      borderColor: theme.colors["status.info.border"],
    },
    positive: {
      backgroundColor: theme.colors["status.positive.bg"],
      borderColor: theme.colors["status.positive.border"],
    },
    warning: {
      backgroundColor: theme.colors["status.warning.bg"],
      borderColor: theme.colors["status.warning.border"],
    },
    neutralText: { color: theme.colors["status.neutral.text"] },
    infoText: { color: theme.colors["status.info.text"] },
    positiveText: { color: theme.colors["status.positive.text"] },
    warningText: { color: theme.colors["status.warning.text"] },
  });
