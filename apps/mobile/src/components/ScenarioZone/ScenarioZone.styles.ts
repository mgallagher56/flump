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
    toggle: { marginTop: theme.spacing["0"] },
    content: { gap: theme.spacing["4"] },
    inputs: { gap: theme.spacing["3"] },
  });
