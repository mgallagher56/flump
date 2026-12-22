import { tourAreaCopy } from "@flump/api-contract";
import type { TourAreaKey } from "@flump/api-contract";
import { DOCUMENT_GRID_WIDTH, DocumentIllustration, documentDefinitions, IconTile } from "@repo/ui";
import type { FC } from "react";
import { useUkRules } from "~/hooks/useUkRules";
import { TOUR_AREA_VISUAL } from "../../introVisuals";
import type { IntroTile } from "../../introVisuals";
import { introPictureRecipe } from "./IntroPicture.styles";

export type IntroPictureProps =
  | {
      /** A tour area's example: its document scene with the note on it. */
      area: TourAreaKey;
      tiles?: never;
      id?: string;
    }
  | {
      area?: never;
      /** Stamps instead of a scene: the switches screen, a section's intro, Home's help. */
      tiles: ReadonlyArray<IntroTile>;
      id?: string;
    };

/**
 * The intro's example picture: an area's document scene with its note (under a drawn arrow, or a
 * toast over its foot), or a cluster of stamps. Decorative: the words beside it say the same. The
 * note is real text, so it is not hidden from assistive technology.
 */
export const IntroPicture: FC<IntroPictureProps> = ({ area, tiles, id }) => {
  const classes = introPictureRecipe();
  const ukRules = useUkRules();
  if (tiles) {
    return (
      <div className={classes.root} data-testid={id} id={id}>
        <div className={classes.tiles} data-intro-tiles="">
          {tiles.map((tile, index) => (
            // A list of stamps never reorders, and two can be the same stamp, so the place is the key.
            <IconTile domain={tile.domain} icon={tile.icon} key={`tile-${String(index)}`} />
          ))}
        </div>
      </div>
    );
  }
  const copy = tourAreaCopy(area, ukRules);
  const visual = TOUR_AREA_VISUAL[area];
  const picture = documentDefinitions[visual.scene];
  // The arrow points at the scene's key figure (its `focus`), so it rises from the note to that
  // figure, not to the picture as a whole (Marc, 20 Dec 2026: Budget's left over, Pay's net pay).
  const focus = copy.tipKind === "arrow" ? picture.focus : undefined;
  return (
    <div className={classes.root} data-area-picture={area} data-testid={id} id={id}>
      <div className={classes.scene}>
        <div className={classes.frame}>
          <DocumentIllustration scene={visual.scene} size="xl" />
          {focus ? (
            // Drawn in the scene's own grid over the scene, so the tip stays on the figure at any
            // width. The shaft runs past the scene's foot to the note under it.
            <svg
              aria-hidden="true"
              className={classes.arrow}
              data-arrow-tip={`${focus.x} ${focus.y}`}
              focusable="false"
              viewBox={`0 0 ${DOCUMENT_GRID_WIDTH} ${picture.height}`}
            >
              <path
                className={classes.arrowPath}
                d={arrowPath(focus.x, focus.y, picture.height)}
                pathLength={24}
              />
            </svg>
          ) : null}
        </div>
      </div>
      {copy.tipKind === "arrow" ? (
        <div className={classes.tipRow}>
          <p className={classes.note} data-tip="arrow">
            {copy.tip}
          </p>
        </div>
      ) : (
        <p className={classes.toast} data-tip="toast">
          <IconTile domain={visual.tile.domain} icon={visual.tile.icon} size={24} />
          <span className={classes.toastText}>{copy.tip}</span>
        </p>
      )}
    </div>
  );
};

/** How far the arrow's shaft runs past the scene's foot, in grid units, to reach the note. */
const ARROW_PAST_FOOT = 14;

/**
 * A hand-drawn arrow rising to (x, y): a slight curve up from below the scene's foot, then the
 * two strokes of its head.
 */
function arrowPath(x: number, y: number, height: number): string {
  const foot = height + ARROW_PAST_FOOT;
  const bend = (foot - y) / 3;
  const shaft = `M${x} ${foot} C ${x - 6} ${foot - bend}, ${x - 6} ${y + bend}, ${x} ${y}`;
  const head = `M${x} ${y} L ${x - 7} ${y + 7} M${x} ${y} L ${x + 7} ${y + 6}`;
  return `${shaft} ${head}`;
}
