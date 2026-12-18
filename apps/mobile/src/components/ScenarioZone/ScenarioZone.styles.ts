import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

/**
 * The dashed illustration card (web's `scenarioZone`, E16 4.4 and E17 5A): no fill, so the canvas
 * shows through and the zone stays lighter than a saved card; a 1 point dashed `border.input` edge
 * (3:1 or more on the canvas in both themes), web's 24 point corners and 16 point padding. Never
 * the hero surface: a scenario outcome is not a saved figure (AGENTS.md section 3). No grain and
 * no shadow: it is not a card holding saved figures.
 */
export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    base: {
      alignSelf: "stretch",
      borderWidth: 1,
      borderStyle: "dashed",
      borderRadius: theme.radii["2xl"],
      borderColor: theme.colors["border.input"],
      padding: theme.spacing["4"],
      gap: theme.spacing["4"],
    },
    header: { gap: theme.spacing["2"] },
    // The title and the chip share a row and the chip wraps under a long title, as on web.
    titleRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      justifyContent: "space-between",
      gap: theme.spacing["2"],
    },
    title: { flexShrink: 1 },
    /**
     * Web's disclosure pill (B14): an outline in `border.strong` with `lg` corners, the label and its
     * chevron. Pressable keeps it at least 48 points high, so the target is met without a hit slop.
     */
    toggle: {
      flexDirection: "row",
      alignItems: "center",
      alignSelf: "flex-start",
      gap: theme.spacing["2"],
      // With the header's 8 point gap this puts the button 16 points under the text, as web.
      marginTop: theme.spacing["2"],
      paddingHorizontal: theme.spacing["3"],
      borderWidth: 1,
      borderColor: theme.colors["border.strong"],
      borderRadius: theme.radii.lg,
    },
    toggleLabel: { flexShrink: 1 },
    down: { transform: [{ rotate: "90deg" }] },
    up: { transform: [{ rotate: "-90deg" }] },
    content: { gap: theme.spacing["4"] },
    inputs: { gap: theme.spacing["3"] },
  });
