import { ORB_TONES_BY_AREA } from "../OrbGroup/OrbGroup.styles";
import type { OrbArea, OrbSlot, OrbTone } from "../OrbGroup/OrbGroup.styles";
import type { ClusterOrb } from "./OrbCluster.styles";

/** The phone width the sizes here are drawn for, in points. */
const DRAWN_FOR = 360;
/** A phone set to show more on its screen is about 600 points across, so its bubbles grow. */
const LARGEST = 1.6;
/** How much of a bubble the edge of the screen cuts off. */
const CUT = 0.2;

/** A bubble tucked behind a card, and the largest that must end above the words under the title. */
const BEHIND_CARD = 80;
const OVER_WORDS = 60;
/** How far the title's bubbles drift down (`ORB_DRIFT`), and how much they grow about their middle. */
const DRIFT_DOWN = 2;
const DRIFT_GROWTH = 1.0125;
/** The second bubble beside the title, as a share of the first: its size and how far down it is. */
const SECOND = 0.36;
const SECOND_TOP = 0.49;
/** How much of the second must show above a card. The first grows with the phone; the title does not. */
const SECOND_SHOWS = 0.6;
/** The title stops this far short of the bubbles, past the 4 points they drift. */
const TITLE_GAP = 8;

const grown = (size: number, pageWidth: number) =>
  Math.round(size * Math.min(LARGEST, Math.max(1, pageWidth / DRAWN_FOR)));

export interface TitleBubbles {
  readonly slots: ReadonlyArray<OrbSlot>;
  /** How far the title stops short of its column's right edge. */
  readonly room: number;
}

/**
 * The two bubbles beside a page's title, the first cut by the right edge of the screen, in points
 * from the title block's top right corner. `side` is the room either side of the page's column.
 * A page that opens with an opaque card has them larger and tucked behind it; any other opens with
 * words, so there they end inside `toWords`, the points from the title's top to what it opens with.
 */
export function titleBubbles(page: {
  width: number;
  side: number;
  opensWithCard: boolean;
  toWords: number;
}): TitleBubbles {
  const first = page.opensWithCard
    ? grown(BEHIND_CARD, page.width)
    : Math.min(OVER_WORDS, Math.floor((page.toWords - DRIFT_DOWN) / DRIFT_GROWTH));
  const right = -Math.round(page.side + first * CUT);
  const size = Math.round(first * SECOND);
  const second = {
    size,
    right: right + first,
    top: Math.round(Math.min(first * SECOND_TOP, page.toWords - size * SECOND_SHOWS)),
  };
  return {
    slots: [{ size: first, right, top: 0 }, second],
    room: Math.max(0, second.right + second.size + TITLE_GAP),
  };
}

/**
 * The two bubbles at the foot of a page, in the empty room kept there for the plus and at the other
 * edge from it. `height` is that room's, and no words are ever in it.
 */
export function footBubbles(area: OrbArea, height: number): ReadonlyArray<ClusterOrb> {
  const [, first, second] = ORB_TONES_BY_AREA[area];
  return [
    { tone: first, size: 72, x: 22, y: height / 2 },
    { tone: second, size: 24, x: 76, y: height / 2 + 18 },
  ];
}

/** The bubbles in the corner of a card with nothing set: the corner cuts the larger one. */
const IN_CORNER = 72;
const IN_CORNER_CUT = 0.25;
const BESIDE_CORNER = 24;

/**
 * Two bubbles in the lower right corner of a card with nothing set yet, level with the link at its
 * foot: only as many as stand clear of the link's words, and none taller than its row.
 */
export function cornerBubbles(
  tone: OrbTone,
  card: { width: number; height: number },
  link: { x: number; y: number; width: number },
): ReadonlyArray<ClusterOrb> {
  const shows = IN_CORNER * (1 - IN_CORNER_CUT);
  const left = card.width - shows;
  const clearFrom = link.x + link.width + TITLE_GAP;
  if (left < clearFrom || card.height - shows < link.y) {
    return [];
  }
  const middle = IN_CORNER / 2 - shows;
  const big = { tone, size: IN_CORNER, x: card.width + middle, y: card.height + middle };
  const besideX = left - BESIDE_CORNER / 4;
  return besideX - BESIDE_CORNER / 2 < clearFrom
    ? [big]
    : [big, { tone: "sky", size: BESIDE_CORNER, x: besideX, y: card.height - BESIDE_CORNER }];
}
