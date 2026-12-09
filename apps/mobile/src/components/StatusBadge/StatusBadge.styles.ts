import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/** `neutral` for a plain fact ("Left out of net worth"); `info` for a note ("Calculated"). */
export type StatusBadgeTone = "neutral" | "info";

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
    neutralText: { color: theme.colors["status.neutral.text"] },
    infoText: { color: theme.colors["status.info.text"] },
  });
