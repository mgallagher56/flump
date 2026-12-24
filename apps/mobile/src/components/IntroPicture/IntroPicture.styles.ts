import type { TourAreaKey } from "@flump/api-contract";
import { durations, easings } from "@flump/tokens/native";
import { DOCUMENT_GRID_WIDTH, documentDefinitions } from "@repo/ui/illustration-data";
import type { DocumentScene } from "@repo/ui/illustration-data";
import { StyleSheet } from "react-native";
import type { Theme } from "../../theme/ThemeProvider/ThemeProvider";
import type { ClusterOrb } from "../OrbCluster/OrbCluster.styles";
import type { OrbTone } from "../OrbGroup/OrbGroup.styles";

/**
 * The note's entrance, from the motion tokens, as web's: the arrow arrives after `slow`, the note
 * after `scene`, the note with no arrow after `draw`, each over `slow` on the `settle` ease. Under
 * reduced motion the final frame shows at once.
 */
export const TIP_MOTION = {
  arrowDelay: durations.slow,
  noteDelay: durations.scene,
  toastDelay: durations.draw,
  duration: durations.slow,
  easing: easings.settle,
} as const;

/** How far the note rises into place, in points. */
export const TIP_RISE = 8;

/** Each area's panel: its wash, and its large, middle and small orbs. Debt is violet, never rose. */
export const PANEL_LOOK = {
  pay: { tint: "surface.tint.teal", orbs: ["sky", "teal", "violet"] },
  budget: { tint: "surface.tint.teal", orbs: ["teal", "sky", "violet"] },
  debt: { tint: "surface.tint.violet", orbs: ["teal", "sky", "violet"] },
  savings: { tint: "surface.tint.sky", orbs: ["violet", "sky", "teal"] },
  accounts: { tint: "surface.tint.teal", orbs: ["teal", "sky", "violet"] },
} as const satisfies Record<
  TourAreaKey,
  { tint: keyof Theme["colors"]; orbs: readonly [OrbTone, OrbTone, OrbTone] }
>;

/** Sample documents are never drawn under this width (their grid's 300), so their words stay legible. */
export const DOCUMENT_MIN = 280;
const DOCUMENT_MAX_PIECE = 520;
/** From this width the panel is a large phone's or a tablet's, and the document takes a little more. */
const WIDE_PANEL = 480;
const PANEL_MIN = 320;
const TIP_HEIGHT = 36;
/** What a document past its smallest leaves of the panel to the orbs over it. */
const ORB_ROOM = 100;
const SMALLEST_LARGE_ORB = 60;
/** The least room between an orb and the panel's edge. */
const ORB_EDGE = 12;
const TIP_OVERLAP = { arrow: 4, toast: 12 } as const;

export interface PanelLayout {
  readonly documentWidth: number;
  readonly foot: number;
  readonly orbs: ReadonlyArray<ClusterOrb>;
}

/**
 * Sizes a panel's contents from the room it has. The document's own piece, not its grid with the
 * blank margins, takes 76% of the width (86% on a wide panel); the orbs fill what is left above it.
 */
export function panelLayout(
  area: TourAreaKey,
  scene: DocumentScene,
  { width, height }: { width: number; height: number },
): PanelLayout {
  const picture = documentDefinitions[scene];
  const piece = picture.pieces.at(-1);
  const pieceShare = (piece?.width ?? DOCUMENT_GRID_WIDTH) / DOCUMENT_GRID_WIDTH;
  const heightShare = picture.height / DOCUMENT_GRID_WIDTH;
  const foot = 18 + Math.min(Math.max((height - 460) * 0.08, 0), 40);
  const byWidth = Math.min(width * (width >= WIDE_PANEL ? 0.86 : 0.76), DOCUMENT_MAX_PIECE);
  const byHeight = (height - foot - TIP_HEIGHT - ORB_ROOM) / heightShare;
  const documentWidth = Math.max(DOCUMENT_MIN, Math.min(byWidth / pieceShare, byHeight));
  const documentTop = height - foot - TIP_HEIGHT - documentWidth * heightShare;
  // On a tall panel the document stops growing at the width, so the orbs grow into what is over it.
  const large = Math.min(width * 0.72, documentTop + 18);
  if (large < SMALLEST_LARGE_ORB) {
    return { documentWidth, foot, orbs: [] };
  }
  const x = Math.min(width * 0.62, width - large / 2 - ORB_EDGE);
  const highest = large / 2 + 22;
  const y = Math.max(highest, documentTop + 36 - large / 2);
  // The panel's height past what the largest orb fills: the smaller two rise into it.
  const spare = y - highest;
  const [first, second, third] = PANEL_LOOK[area].orbs;
  return {
    documentWidth,
    foot,
    orbs: [
      { tone: first, size: large, x, y },
      {
        tone: second,
        size: large * 0.46,
        x: Math.max(x - large * 0.72, large * 0.23 + ORB_EDGE),
        y: y - large * 0.2 - spare * 0.5,
      },
      {
        tone: third,
        size: large * 0.24,
        x: Math.min(x + large * 0.5, width - large * 0.12 - ORB_EDGE),
        y: y - large * 0.42 - spare * 0.72,
      },
    ],
  };
}

/** The arrow's box beside the figure it points at, in the document's own points. */
export function arrowBox(scene: DocumentScene, documentWidth: number) {
  const { focus, height } = documentDefinitions[scene];
  if (!focus) {
    return null;
  }
  const scale = documentWidth / DOCUMENT_GRID_WIDTH;
  const top = focus.y * scale + 2;
  return {
    left: focus.x * scale - ARROW.tipX,
    top,
    width: ARROW.width,
    height: height * scale - TIP_OVERLAP.arrow + 2 - top,
  };
}

const ARROW = { width: 30, tipX: 20 } as const;

/** A curve from the note up to the figure, with its head at the top. */
export function arrowPath(height: number): string {
  const { tipX } = ARROW;
  return `M10 ${height} C 4 ${height * 0.66}, ${tipX - 8} ${height * 0.33}, ${tipX} 2 M${tipX} 2 l-9 5 M${tipX} 2 l5 9`;
}

export const createStyles = (theme: Theme) =>
  StyleSheet.create({
    panel: {
      alignSelf: "stretch",
      minHeight: PANEL_MIN,
      justifyContent: "flex-end",
      borderRadius: theme.radii.panel,
      borderWidth: 1,
      borderColor: theme.colors.border,
      backgroundColor: theme.colors["surface.card"],
      boxShadow: theme.shadows.depth,
    },
    panelFill: { flexGrow: 1 },
    backdrop: {
      position: "absolute",
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      overflow: "hidden",
      borderRadius: theme.radii.panel - 1,
    },
    wash: {
      position: "absolute",
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      opacity: theme.scheme === "dark" ? 0.42 : 0.44,
    },
    document: { alignSelf: "center" },
    // The document at its smallest and its note hold the panel open, unseen, until the panel's room is known.
    unmeasured: { opacity: 0 },
    arrow: { position: "absolute" },
    note: {
      alignSelf: "flex-end",
      flexShrink: 1,
      marginHorizontal: theme.spacing["4"],
      marginTop: -TIP_OVERLAP.arrow,
      paddingVertical: theme.spacing["2"],
      paddingHorizontal: theme.spacing["3"],
      borderRadius: theme.radii.lg,
      backgroundColor: theme.colors["surface.contrast"],
    },
    noteOverDocument: { marginTop: -TIP_OVERLAP.toast },
    // Stamps instead of a scene: two to a row, with room round them.
    tiles: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "center",
      gap: theme.spacing["4"],
      paddingVertical: theme.spacing["6"],
    },
  });
