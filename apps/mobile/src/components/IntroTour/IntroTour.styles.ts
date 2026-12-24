import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";
import type { ClusterOrb } from "../OrbCluster/OrbCluster.styles";

/** A step dot's side, in points (web's `1.5` dots, tripled for the current one's width). */
const DOT = 7;

/** Under this window width two tiles side by side would split their words. */
export const NARROW = 340;

const STAGE_MIN = 180;
const TILE_MIN = 112;
const TILE_ROOMY = 128;
const TILE_MAX = 176;
/** What the question's own words, bar, buttons and gaps take beside its tiles, with the orbs' least. */
const QUESTION_WORDS = 616;

/** The answers two to a row; an odd last one has a row to itself. */
export function tileRows<T>(items: ReadonlyArray<T>): Array<Array<T>> {
  const rows: Array<Array<T>> = [];
  for (let i = 0; i < items.length; i += 2) {
    rows.push(items.slice(i, i + 2));
  }
  return rows;
}

/** Whether the question has height to spare past its tiles, which then stay one size under the orbs. */
export const hasRoomForOrbs = (windowHeight: number, rows: number): boolean =>
  windowHeight >= QUESTION_WORDS + rows * TILE_ROOMY;

/** The drawing's box, which its five orbs just fit, from the middle. */
const GRID = { width: 326, height: 316 } as const;
const LARGEST = 1.9;
/** How far apart a tall phone sets the orbs down its height, so they fill it. */
const TALLEST = 1.75;
/** How much of that spread the orbs themselves grow by, once the width has stopped the drawing. */
const GROWS = 0.3;
const WELCOME_ORBS: ReadonlyArray<ClusterOrb> = [
  { tone: "teal", size: 222, x: -34, y: 40 },
  { tone: "sky", size: 112, x: 104, y: -22 },
  { tone: "violet", size: 74, x: 42, y: -116 },
  { tone: "rose", size: 34, x: -104, y: -114 },
  { tone: "teal", size: 20, x: 150, y: 88 },
];

/** The welcome's orbs, scaled to the room and centred in it. */
export function welcomeOrbs(room: { width: number; height: number }): Array<ClusterOrb> {
  const scale = Math.min(room.width / GRID.width, room.height / GRID.height, LARGEST);
  const apart = Math.min(Math.max(room.height / (GRID.height * scale), 1), TALLEST);
  const grown = scale * (1 + (apart - 1) * GROWS);
  const orbs = WELCOME_ORBS.map(({ tone, size, x, y }) => {
    const half = (size * grown) / 2;
    return {
      tone,
      size: half * 2,
      x: Math.min(Math.max(room.width / 2 + x * scale, half), room.width - half),
      y: y * scale * apart,
    };
  });
  // Centred by its edges: spread out, the large orb no longer reaches as far down as the small ones do up.
  const top = Math.min(...orbs.map((orb) => orb.y - orb.size / 2));
  const bottom = Math.max(...orbs.map((orb) => orb.y + orb.size / 2));
  const shift = (room.height - top - bottom) / 2;
  return orbs.map((orb) => ({ ...orb, y: orb.y + shift }));
}

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    // The root fills the screen and each screen's picture takes the height left, so the buttons stay
    // at its foot from one step to the next (owner, 22 December 2026) with no empty band.
    root: { flexGrow: 1, gap: theme.spacing["3"] },
    bar: {
      flexDirection: "row",
      alignItems: "center",
      minHeight: theme.sizes["control.lg"],
      marginTop: -theme.spacing["2"],
    },
    barBack: {
      width: theme.sizes["control.lg"],
      height: theme.sizes["control.lg"],
      marginLeft: -theme.spacing["3"],
      alignItems: "center",
      justifyContent: "center",
    },
    stage: { flexGrow: 1, minHeight: STAGE_MIN },
    logo: {
      flexGrow: 1,
      alignItems: "center",
      justifyContent: "center",
      paddingVertical: theme.spacing["6"],
    },
    words: { gap: theme.spacing["2"] },
    dots: {
      flexGrow: 1,
      flexShrink: 1,
      flexDirection: "row",
      alignItems: "center",
      gap: theme.spacing["1"],
      minHeight: DOT,
    },
    dot: {
      width: DOT,
      height: DOT,
      borderRadius: theme.radii.full,
      backgroundColor: theme.colors["border.strong"],
    },
    // The current screen's dot: longer, in primary, as web's.
    dotCurrent: { width: DOT * 3, backgroundColor: theme.colors.primary },
    picks: { gap: theme.spacing["3"] },
    picksFill: { flexGrow: 1 },
    tileRow: { flexDirection: "row", gap: theme.spacing["3"], minHeight: TILE_ROOMY },
    tileRowFill: { flexGrow: 1, minHeight: TILE_MIN, maxHeight: TILE_MAX },
    // Back, then the way on, from the words' own edge where a tablet leaves room beside them; stacked
    // when the words need the width.
    actions: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "flex-start",
      gap: theme.spacing["3"],
      marginTop: "auto",
      paddingTop: theme.spacing["1"],
    },
    // The way straight in, over the way to the figures: both say more than a word.
    actionsStacked: { flexDirection: "column", flexWrap: "nowrap", justifyContent: "flex-end" },
    next: { flexGrow: 1 },
  });
