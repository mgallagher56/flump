import { IconTile } from "@repo/ui";
import type { FC } from "react";
import type { IntroTile } from "../../introVisuals";
import { introStamps } from "./IntroStamps.styles";

export interface IntroStampsProps {
  tiles: ReadonlyArray<IntroTile>;
}

/** A cluster of large stamps, in place of an example picture. Decorative. */
export const IntroStamps: FC<IntroStampsProps> = ({ tiles }) => (
  <div className={introStamps()} data-intro-tiles="">
    {tiles.map((tile, index) => (
      // A list of stamps never reorders, and two can be the same stamp, so the place is the key.
      <IconTile domain={tile.domain} icon={tile.icon} key={`tile-${String(index)}`} />
    ))}
  </div>
);
