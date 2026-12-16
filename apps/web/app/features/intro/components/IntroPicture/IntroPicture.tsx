import { TOUR_AREA_COPY } from "@flump/api-contract";
import type { TourAreaKey } from "@flump/api-contract";
import { DocumentIllustration, IconTile } from "@repo/ui";
import type { FC } from "react";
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
  const copy = TOUR_AREA_COPY[area];
  const visual = TOUR_AREA_VISUAL[area];
  return (
    <div className={classes.root} data-area-picture={area} data-testid={id} id={id}>
      <div className={classes.scene}>
        <DocumentIllustration scene={visual.scene} size="xl" />
      </div>
      {copy.tipKind === "arrow" ? (
        <div className={classes.tipRow}>
          <svg aria-hidden="true" className={classes.arrow} focusable="false" viewBox="0 0 60 40">
            <path
              className={classes.arrowPath}
              d="M30 38 C 23 28, 23 14, 30 3 M30 3 L 22 10 M30 3 L 38 9"
              pathLength={24}
            />
          </svg>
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
