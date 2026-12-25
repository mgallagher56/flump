import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";

const EDGE = 1;

/** The orb in the top corner: its size, and how much of it the card's edges cut off. */
const ORB = 104;
const ORB_CUT = 28;

/** The corner orb's place in a hero this wide. */
export const cornerOrb = (width: number) => ({
  tone: "sky" as const,
  size: ORB,
  x: width - ORB / 2 + ORB_CUT,
  y: ORB / 2 - ORB_CUT,
});

/** The colours of Home's main card (`HeroFigure`), as web's `PlusHero`. */
export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    hero: {
      alignSelf: "stretch",
      gap: theme.spacing["4"],
      padding: theme.spacing["5"],
      borderWidth: EDGE,
      borderRadius: theme.radii.tray,
      borderColor: theme.colors["border.hero"],
      backgroundColor: theme.colors["surface.hero"],
    },
    /** Left out past `TALLEST_SHADOWED`, as on `Card`. */
    glow: { boxShadow: theme.shadows.heroGlow },
    clip: {
      position: "absolute",
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      overflow: "hidden",
      borderRadius: theme.radii.tray - EDGE,
    },
    title: { paddingRight: ORB - ORB_CUT },
    titleAlone: { paddingRight: 0 },
  });
